import { onAxis } from '../shared/geometry';
import { floorMod } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Axis, Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { elevationConfig } from './elevation';

/**
 * How the roads of the viaducts run. Each stretch of them is ruled into rows, a road down each through room after room with the air
 * between it and the next, and every few rooms one road crosses them all. Over and under those go roads nobody can get to, one
 * above another at every angle, laid over the whole world alike, so that each runs on from room to room as far as it is seen.
 */
export const viaductConfig = {
    /** What runs down a row, and its odds: a road both ways, a road one way, or a gangway for whoever saw to them. */
    rows: { road: 3, slip: 1.5, gangway: 1 },
    /** Half how wide each is, in metres. */
    half: { road: 5, slip: 3.1, gangway: 0.95 },
    /** Every how many rooms a road crosses them all, and half how wide that is. */
    crossings: { every: 4, half: 4 },
    rooms: {
        road: { viaductRoad: 4, viaductGantry: 1.5, viaductToll: 0.9, viaductLayby: 1.3 },
        slip: { viaductRoad: 4, viaductGantry: 1.2, viaductLayby: 1 },
        gangway: { viaductRoad: 1 },
        crossing: { viaductRoad: 1 },
    },
    /**
     * The roads out of reach: how far one is over the next, how far apart the roads at one height lie, half how wide they are, and
     * how near one may come under or over a road that is walked on, all in metres.
     */
    spans: { rise: 8.5, apart: [44, 70], half: [3.2, 5.4], under: 5.5, over: 9.5, lowest: 42, highest: 27 },
} as const satisfies { rooms: Record<string, RoomOdds>; [key: string]: unknown };

export type ViaductRow = keyof typeof viaductConfig.rows;

/** The rooms of the viaducts, each of them roads over the air. */
export const viaductRooms: readonly ArchetypeId[] = ['viaductRoad', 'viaductGantry', 'viaductToll', 'viaductLayby'];

/** The stretch of roads at one height a chunk lies on, as `elevation.ts` lays them. */
const stretchOf = (seed: number, { x, z }: ChunkCoordinates): ChunkCoordinates =>
    voronoiCell(x + 0.5, z + 0.5, elevationConfig.profiles.viaduct.wing, hash(seed, 'wings', 'viaduct')).cell;

/** Where a chunk lies among the roads: the way they run, what runs down its row, and whether another road crosses there. */
export type ViaductPlace = { axis: Axis; row: ViaductRow; isCrossing: boolean };

export const viaductPlaceAt = (seed: number, coordinates: ChunkCoordinates): ViaductPlace => {
    const cell = stretchOf(seed, coordinates);
    const random = new SeededRandom(hash(seed, 'viaducts', cell.x, cell.z));
    const axis = random.pick(['x', 'z'] as const);
    const { every } = viaductConfig.crossings;
    const crossed = random.integer(0, every - 1);
    const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
    const row = new SeededRandom(hash(seed, 'viaduct row', cell.x, cell.z, across)).weighted(viaductConfig.rows);
    return { axis, row, isCrossing: floorMod(along + crossed, every) === 0 };
};

/** How two chunks of one stretch meet: by a road that runs on through both, or with the air between them. Undefined for two stretches. */
export const viaductWay = (
    seed: number,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): 'through' | 'apart' | undefined => {
    const [one, other] = [stretchOf(seed, a), stretchOf(seed, b)];
    if (one.x !== other.x || one.z !== other.z) return undefined;

    const { axis, isCrossing } = viaductPlaceAt(seed, a);
    return (a.z === b.z ? 'x' : 'z') === axis || isCrossing ? 'through' : 'apart';
};

/** The rooms that may stand in a chunk's place among the roads, out of those that may by `odds`; undefined where none may. */
export const viaductOdds = (seed: number, coordinates: ChunkCoordinates, odds: RoomOdds): RoomOdds | undefined => {
    const { row, isCrossing } = viaductPlaceAt(seed, coordinates);
    const rooms = typedEntries(viaductConfig.rooms[isCrossing ? 'crossing' : row] as RoomOdds).filter(
        ([id]) => (odds[id] ?? 0) > 0,
    );
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

/** A road out of reach: every point `p` with `normal · p` near `at`, `height` metres up in the world, and what it is known by. */
export type Span = { normal: Vec2; at: number; half: number; height: number; id: number };

/** The roads out of reach that pass within `reach` metres of `point`, over and under a road that is walked on at `elevation`. */
export const spansNear = (seed: number, point: Vec2, elevation: number, reach: number): Span[] => {
    const { rise, apart, half, under, over, lowest, highest } = viaductConfig.spans;
    const spans: Span[] = [];
    for (let level = Math.ceil((elevation - lowest) / rise); level * rise <= elevation + highest; level++) {
        const off = level * rise - elevation;
        if (off > -under && off < over) continue;

        const random = new SeededRandom(hash(seed, 'viaduct spans', level));
        // Never two heights running the same way, whatever is drawn.
        const angle = level * 1.15 + random.range(-0.3, 0.3);
        const spacing = random.range(...apart);
        const wide = random.range(...half);
        const offset = random.range(0, spacing);
        const normal: Vec2 = [Math.cos(angle), Math.sin(angle)];
        const along = normal[0] * point[0] + normal[1] * point[1] - offset;
        for (let line = Math.ceil((along - reach - wide) / spacing); line * spacing <= along + reach + wide; line++)
            spans.push({
                normal,
                at: line * spacing + offset,
                half: wide,
                height: level * rise,
                id: hash(level, line),
            });
    }
    return spans;
};

/** Whether the lamp `index` lamps along a road out of reach still comes on. */
export const isLampLit = (seed: number, { id }: Span, index: number): boolean =>
    hashUnit(seed, 'viaduct lamp', id, index) < 0.62;
