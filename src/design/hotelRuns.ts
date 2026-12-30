import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { journeyEditionOf, laysHotelRuns } from './journey';
import { wingCellOf } from './moods';
import type { EdgeOdds } from './worldConfig';

/**
 * Wings of a hotel that are one thing from end to end. In a run of `corridors` every corridor lies along the same line as
 * the one before it, so they meet through the walls and go on as one, with floors round a stair here and there among them.
 * In a run of `lobbies` nothing stands between one lobby and the next, and they go on as far as the lamps show.
 */
export const hotelRunConfig = {
    /** The share of wings that are each. */
    share: { corridors: 0.34, lobbies: 0.15 },
    rooms: {
        corridors: { longCorridor: 5, hotelFloors: 1.3, friarsCorridor: 0.9 },
        lobbies: { endlessLobby: 7, grandReception: 1 },
    },
    /** How wide the way from one corridor of a run into the next is, in metres. */
    wayWidth: 2.2,
    /** The edges across a run of corridors, where a door now and then leads out of one of its rooms. */
    beside: { wall: 0.76, door: 0.24 },
} as const satisfies {
    share: Record<string, number>;
    rooms: Record<string, Partial<Record<ArchetypeId, number>>>;
    wayWidth: number;
    beside: EdgeOdds;
};

export type HotelRun = { kind: 'corridors'; axis: Axis } | { kind: 'lobbies' };

/** What the wing of a hotel a chunk lies in is a run of, if it is one. */
export const hotelRunAt = (seed: number, coordinates: ChunkCoordinates): HotelRun | undefined => {
    if (!laysHotelRuns(journeyEditionOf(seed))) return undefined;

    const { cell } = wingCellOf(seed, coordinates);
    const roll = hashUnit(seed, 'hotel run', cell.x, cell.z);
    const { corridors, lobbies } = hotelRunConfig.share;
    if (roll < corridors)
        return {
            kind: 'corridors',
            axis: new SeededRandom(hash(seed, 'hotel run', cell.x, cell.z, 'axis')).pick(['x', 'z'] as const),
        };
    return roll < corridors + lobbies ? { kind: 'lobbies' } : undefined;
};

/** The rooms of a run, out of those that may stand here by `odds`; `odds` themselves where the chunk lies in no run, or none may. */
export const hotelRunOdds = (
    seed: number,
    coordinates: ChunkCoordinates,
    odds: Partial<Record<ArchetypeId, number>>,
): Partial<Record<ArchetypeId, number>> | undefined => {
    const run = hotelRunAt(seed, coordinates);
    if (!run) return undefined;

    const rooms = Object.entries(hotelRunConfig.rooms[run.kind]).filter(([id]) => (odds[id as ArchetypeId] ?? 0) > 0);
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

/** How two chunks of one run meet: whichever way it runs, `through` it, or `beside` one another across a run of corridors. */
export const hotelRunWay = (
    seed: number,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): 'through' | 'beside' | 'open' | undefined => {
    const run = hotelRunAt(seed, a);
    const [one, other] = [wingCellOf(seed, a).cell, wingCellOf(seed, b).cell];
    if (!run || one.x !== other.x || one.z !== other.z) return undefined;
    if (run.kind === 'lobbies') return 'open';

    return (a.z === b.z ? 'x' : 'z') === run.axis ? 'through' : 'beside';
};
