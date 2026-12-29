import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId } from './archetypes';
import { elevationConfig } from './elevation';
import { journeyEditionOf, laysLongAisles } from './journey';

/**
 * Whole floors of the mainframe that are one hall: nothing stands between one room and the next, and the rows of machines
 * run on in line from each into the other, further than the lamps show. A tower or a chasm may stand open in the midst.
 */
export const longAisleConfig = {
    /** The share of floors that are such a hall. */
    share: 0.42,
    rooms: { longAisles: 10, rackTower: 0.8, rackChasm: 0.8 },
} as const satisfies { share: number; rooms: Partial<Record<ArchetypeId, number>> };

/** The floor of the mainframe a chunk lies on, as `elevation.ts` lays them. */
const floorOf = (seed: number, { x, z }: ChunkCoordinates) =>
    voronoiCell(x + 0.5, z + 0.5, elevationConfig.profiles.mainframe.wing, hash(seed, 'wings', 'mainframe')).cell;

/** Which way the rows run on the floor of the mainframe a chunk lies on, where the floor is one hall. */
export const longAislesAt = (seed: number, coordinates: ChunkCoordinates): Axis | undefined => {
    if (!laysLongAisles(journeyEditionOf(seed))) return undefined;

    const floor = floorOf(seed, coordinates);
    if (hashUnit(seed, 'long aisles', floor.x, floor.z) >= longAisleConfig.share) return undefined;

    return new SeededRandom(hash(seed, 'long aisles', floor.x, floor.z, 'axis')).pick(['x', 'z'] as const);
};

/** The rooms of such a hall, out of those that may stand at `coordinates` by `odds`; undefined where there is no hall, or none may. */
export const longAisleOdds = (
    seed: number,
    coordinates: ChunkCoordinates,
    odds: Partial<Record<ArchetypeId, number>>,
): Partial<Record<ArchetypeId, number>> | undefined => {
    if (!longAislesAt(seed, coordinates)) return undefined;

    const rooms = typedEntries(longAisleConfig.rooms).filter(([id]) => (odds[id] ?? 0) > 0);
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

/** Whether two chunks of the mainframe lie in one such hall, with nothing between them. */
export const isOneHall = (seed: number, [a, b]: readonly [ChunkCoordinates, ChunkCoordinates]): boolean => {
    const [one, other] = [floorOf(seed, a), floorOf(seed, b)];
    return longAislesAt(seed, a) !== undefined && one.x === other.x && one.z === other.z;
};
