import { hash, SeededRandom } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates, Side, ZoneId } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { neighborOf } from '../world/chunkKeys';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId } from './archetypes';
import type { EdgeOdds } from './worldConfig';

/**
 * The estate on the hill: a good stretch of the back gardens where the houses show their fronts, laid out in straight streets
 * of villas behind garden walls, on a summer afternoon with nobody out. Every estate of a world lies on one plan, so its
 * streets run on from room to room, and two estates side by side are one.
 */

/** Where a chunk lies on the plan: on a street, on the shorter street that joins two of them, where they cross, or on the land between. */
export type EstatePlace = 'street' | 'side' | 'crossing' | 'plot';

export const hillEstateConfig = {
    zone: 'backyards',
    /** The ground the back gardens are parted into for it, in cells of so many chunks, and the share of them that are an estate. */
    ground: { cellSize: 8, share: 0.45 },
    /** Chunks from one street to the next, and from one side street to the next. */
    blocks: { across: 2, along: 3 },
    /** The rooms of each place, which come up nowhere else in the gardens. */
    rooms: {
        street: ['villaStreet'],
        side: ['villaStreet'],
        crossing: ['villaCrossing'],
        plot: [
            'villaPlot',
            'ochreVilla',
            'whiteWallGarden',
            'pineLot',
            'pinkCottage',
            'terraceHouse',
            'roofTerraceHouse',
            'rowOfHouses',
            'pinePark',
        ],
    },
    /** The street that climbs to a higher part of the estate, in place of a flat one, and the most it climbs, in metres. */
    climb: { room: 'climbingStreet', most: 4.6 },
    /** The light over it: a clear sky, a high sun and very little haze. */
    summer: {
        fog: { color: '#c4d3e2', densityPerMeter: 0.0125 },
        sky: { zenithColor: '#3b78c8', stars: 0, clouds: 0.4 },
        hemisphere: { skyColor: '#cddfff', groundColor: '#8f8062', intensity: 1.15 },
        sun: { intensity: 4.6, color: '#fff0d6' },
        exposure: 0.84,
        darkness: 0,
        grade: { tint: [1.02, 1, 0.97], shade: [0.95, 0.96, 1], saturation: 1.02, contrast: 1.06, vignette: 0.3 },
    },
} as const satisfies {
    zone: ZoneId;
    ground: { cellSize: number; share: number };
    blocks: { across: number; along: number };
    rooms: Record<EstatePlace, readonly ArchetypeId[]>;
    climb: { room: ArchetypeId; most: number };
    summer: Partial<ZoneDefinition['atmosphere']>;
};

const estateRooms: ReadonlySet<ArchetypeId> = new Set([
    ...Object.values(hillEstateConfig.rooms).flat(),
    hillEstateConfig.climb.room,
]);

export const isEstateRoom = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && estateRooms.has(archetype);

/** Whether a chunk of the back gardens lies on an estate. */
export const liesOnEstate = (seed: number, { x, z }: ChunkCoordinates): boolean => {
    const { cellSize, share } = hillEstateConfig.ground;
    const { cell } = voronoiCell(x + 0.5, z + 0.5, cellSize, hash(seed, 'estate ground'));
    return new SeededRandom(hash(seed, 'hill estate', cell.x, cell.z)).chance(share);
};

/** The axis the streets of a world's estates run along. */
export const estateAxis = (seed: number): Axis => (hash(seed, 'estate streets') % 2 ? 'x' : 'z');

export const estatePlaceAt = (seed: number, { x, z }: ChunkCoordinates): EstatePlace => {
    const { across, along } = hillEstateConfig.blocks;
    const [a, c] = estateAxis(seed) === 'x' ? [x, z] : [z, x];
    const isOnStreet = c % across === 0;
    const isOnSide = a % along === 0;
    if (isOnStreet) return isOnSide ? 'crossing' : 'street';
    return isOnSide ? 'side' : 'plot';
};

/** The axis the street of a chunk runs along: the estate's own, or across it on a street that joins two others. */
export const streetAxisAt = (seed: number, coordinates: ChunkCoordinates): Axis => {
    const isSide = estatePlaceAt(seed, coordinates) === 'side';
    return isSide === (estateAxis(seed) === 'x') ? 'z' : 'x';
};

/**
 * Whether the street of a chunk climbs to the higher ground `raised` tells of, its neighbours that lie higher and by how much:
 * where only the street's own next stretch does, and no further up than a street can climb in one.
 */
export const climbsAsStreet = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    raised: readonly { side: Side; rise: number }[],
): boolean => {
    if (zone !== hillEstateConfig.zone || !liesOnEstate(seed, coordinates) || raised.length !== 1) return false;
    if (!['street', 'side'].includes(estatePlaceAt(seed, coordinates))) return false;

    const [{ side, rise }] = raised;
    const ends: readonly Side[] = streetAxisAt(seed, coordinates) === 'x' ? ['w', 'e'] : ['n', 's'];
    return (
        ends.includes(side) && rise <= hillEstateConfig.climb.most && liesOnEstate(seed, neighborOf(coordinates, side))
    );
};

/** `odds` for a new chunk of `zone`: on an estate only the rooms of its place on the plan, and none of them anywhere else. */
export const estateOdds = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    odds: Partial<Record<ArchetypeId, number>>,
): { isEstate: boolean; odds: Partial<Record<ArchetypeId, number>> } => {
    if (zone !== hillEstateConfig.zone) return { isEstate: false, odds };

    const here: readonly ArchetypeId[] = hillEstateConfig.rooms[estatePlaceAt(seed, coordinates)];
    const own = Object.entries(odds).filter(([id]) => here.includes(id as ArchetypeId));
    if (liesOnEstate(seed, coordinates) && own.some(([, weight]) => weight > 0))
        return { isEstate: true, odds: Object.fromEntries(own) };

    return {
        isEstate: false,
        odds: Object.fromEntries(Object.entries(odds).filter(([id]) => !isEstateRoom(id as ArchetypeId))),
    };
};

/** Nothing parts two rooms of an estate but what they build themselves: the streets run on, and so do the gardens. */
export const estateEdgeOdds = (
    seed: number,
    zone: ZoneId,
    chunks: readonly [ChunkCoordinates, ChunkCoordinates],
): EdgeOdds | undefined =>
    zone === hillEstateConfig.zone && chunks.every((chunk) => liesOnEstate(seed, chunk)) ? { open: 1 } : undefined;

const summered = new WeakMap<ZoneDefinition, ZoneDefinition>();

/** `zone` as it is over an estate, in the light of the summer. The same zone always gives the same object. */
export const inSummer = (zone: ZoneDefinition): ZoneDefinition => {
    const known = summered.get(zone);
    if (known) return known;

    const summer: ZoneDefinition = { ...zone, atmosphere: { ...zone.atmosphere, ...hillEstateConfig.summer } };
    summered.set(zone, summer);
    return summer;
};
