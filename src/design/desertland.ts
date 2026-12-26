import { smoothstep } from '../shared/math';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { offsetsWithin } from '../world/chunkKeys';
import { cellPoint } from '../world/zoneMap';
import type { ArchetypeId } from './archetypes';
import { blockAt, precincts } from './precincts';
import { worldConfig } from './worldConfig';

/**
 * The lie of the desert (`ZoneDefinition.terrain.erg`): great dunes one behind another, bare from crest to crest, and a
 * long way apart in the pans between them one thing at a time, such as a temple, a motel or a ship. All of it is worked
 * out from a point of the world alone, so the dunes run on through as many chunks as there are. Metres, but for `sites`.
 */
export const desertlandConfig = {
    zone: 'desert',
    /** The room that is nothing but sand, which every chunk is that no landmark stands in. */
    ground: 'dunes',
    /**
     * One landmark to a cell this many chunks across, but where another would stand less than `apart` chunks from it, and
     * where a great building does less than `offBuildings` (`precincts.ts`).
     */
    sites: { cellSize: 5, apart: 3.5, offBuildings: 2 },
    /**
     * The dunes: how high a crest stands at the most and what share of that at the least, how far it is from one to the next,
     * how long a crest runs before it rises or dips, and how far and how often it swings out of line.
     */
    crests: { height: 8.5, least: 0.35, across: 68, along: 120, swing: 0.5, swingAlong: 95 },
    /** The share of the way from trough to trough the wind blows the sand up; it falls down the rest at the angle sand lies at. */
    windward: 0.7,
    /** How far from the middle of a landmark's chunk the sand lies level, and where the dunes round it stand in full. */
    pan: [11, 44],
} as const satisfies { zone: ZoneId; ground: ArchetypeId } & Record<string, unknown>;

/** The landmarks' cells by world: the middle of the chunk one stands in, or undefined for a bare cell. */
const sites = new Map<number, Map<string, Vec2 | undefined>>();

/** The chunk a landmark of a cell would stand in, and what decides which of two that lie too close does. */
const siteIn = (stream: number, cell: ChunkCoordinates) => {
    const { x, z } = cellPoint(cell, desertlandConfig.sites.cellSize, stream);
    return { x: Math.floor(x), z: Math.floor(z), claim: hashUnit(stream, cell.x, cell.z, 'claim') };
};

/**
 * Whether a great building may stand within `sites.offBuildings` of a chunk. It goes by one plan in every world, whatever
 * edition laid it, since the workers that draw the ground are not told the edition.
 */
const isBesideBuilding = (seed: number, { x, z }: ChunkCoordinates): boolean =>
    offsetsWithin(0, desertlandConfig.sites.offBuildings).some(
        ([dx, dz]) => !!blockAt(seed, { x: x + dx, z: z + dz }, precincts.loneHalls),
    );

/** The chunk a cell's landmark stands in, or undefined where the cell is bare. */
const siteOf = (seed: number, cell: ChunkCoordinates): ChunkCoordinates | undefined => {
    const stream = hash(seed, 'landmarks');
    const { x, z, claim } = siteIn(stream, cell);
    const yields = cellsRound(cell).some((other) => {
        const beside = siteIn(stream, other);
        return beside.claim > claim && Math.hypot(beside.x - x, beside.z - z) < desertlandConfig.sites.apart;
    });
    return yields || isBesideBuilding(seed, { x, z }) ? undefined : { x, z };
};

/** A cell and the eight round it. */
const cellsRound = ({ x, z }: ChunkCoordinates): ChunkCoordinates[] =>
    [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => ({ x: x + dx, z: z + dz })));

const cellAt = ({ x, z }: ChunkCoordinates): ChunkCoordinates => {
    const { cellSize } = desertlandConfig.sites;
    return { x: Math.floor(x / cellSize), z: Math.floor(z / cellSize) };
};

/** How far a world point lies from the middle of the nearest landmark's chunk. */
const offLandmark = (seed: number, [x, z]: Vec2): number => {
    let known = sites.get(seed);
    if (!known) {
        known = new Map();
        sites.set(seed, known);
    }
    const size = worldConfig.chunkSize;
    const here = cellAt({ x: x / size, z: z / size });
    let nearest = Number.POSITIVE_INFINITY;
    for (const cell of cellsRound(here)) {
        const key = `${cell.x},${cell.z}`;
        if (!known.has(key)) {
            const site = siteOf(seed, cell);
            known.set(key, site && [(site.x + 0.5) * size, (site.z + 0.5) * size]);
        }
        const middle = known.get(key);
        if (middle) nearest = Math.min(nearest, Math.hypot(middle[0] - x, middle[1] - z));
    }
    return nearest;
};

/**
 * What a chunk of the desert is, out of `rooms`: the landmark dealt to its cell, if it stands in this chunk, or bare
 * dunes. The landmarks are dealt out over the cells in one order, each row starting further on in it, so the same one
 * never comes up again until several others have, whichever way anyone walks.
 */
export const desertRoomAt = (
    seed: number,
    coordinates: ChunkCoordinates,
    rooms: readonly ArchetypeId[],
): ArchetypeId => {
    const { ground } = desertlandConfig;
    const cell = cellAt(coordinates);
    const site = siteOf(seed, cell);
    const landmarks = rooms.filter((id) => id !== ground);
    if (!landmarks.length || site?.x !== coordinates.x || site.z !== coordinates.z) return ground;

    const dealt = new SeededRandom(hash(seed, 'landmarks', 'order')).shuffle(landmarks);
    const turn = (cell.x + Math.round(Math.sqrt(dealt.length)) * cell.z) % dealt.length;
    return dealt[(turn + dealt.length) % dealt.length];
};

/** The height of a dune's side, from 0 to 1, `along` of the way from one trough to the next: a long rise to a sharp crest, and a short fall. */
const duneSide = (along: number): number => {
    const { windward } = desertlandConfig;
    if (along < windward) {
        const risen = along / windward;
        return risen * risen * (1.6 - 0.6 * risen);
    }
    return ((1 - along) / (1 - windward)) ** 1.35;
};

/** How far the great dunes lift the desert at a world point: nothing round a landmark, and 0 or more everywhere. */
export const desertlandLift = (seed: number, point: Vec2): number => {
    const { crests, pan } = desertlandConfig;
    const level = smoothstep(pan[0], pan[1], offLandmark(seed, point));
    if (level <= 0) return 0;

    const [x, z] = point;
    const stream = hash(seed, 'great dunes');
    const wind = ((stream % 360) * Math.PI) / 180;
    const [u, v] = [x * Math.cos(wind) + z * Math.sin(wind), z * Math.cos(wind) - x * Math.sin(wind)];
    const way = u / crests.across + crests.swing * valueNoise(v / crests.swingAlong, u / crests.along, stream);
    const risen = 0.5 + 0.5 * valueNoise(u / crests.along, v / crests.along, stream + 1);
    const height = crests.height * (crests.least + (1 - crests.least) * risen);
    return level * height * duneSide(way - Math.floor(way));
};
