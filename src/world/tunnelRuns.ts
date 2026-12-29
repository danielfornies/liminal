import { dipConfig } from '../design/dips';
import type { ChunkCoordinates, Side } from '../types/world';
import { chunkKey, neighborOf, sideToward } from './chunkKeys';

/** A room of a run, and the sides its way comes in and goes out by. */
export type RunRoom = { room: ChunkCoordinates; ways: [Side, Side] };

/** What finding a run reads of the plan. */
export type RunPlan = {
    /** The two sides a tunnel with one way through it opens by; undefined for any other room. */
    throughOf: (room: ChunkCoordinates) => [Side, Side] | undefined;
    /** Whether nothing hangs between two rooms that open into one another. */
    runsOn: (room: ChunkCoordinates, side: Side) => boolean;
};

/** How far a run is followed either way, in rooms, before it is taken to have no end. */
const furthest = 30;

/** The rooms past `room` out of its `side`, as far as the tunnels run on, or undefined where they never end. */
const followed = ({ throughOf, runsOn }: RunPlan, room: ChunkCoordinates, side: Side): RunRoom[] | undefined => {
    const rooms: RunRoom[] = [];
    let [at, out] = [room, side];
    while (runsOn(at, out)) {
        const next = neighborOf(at, out);
        const through = throughOf(next);
        if (!through) break;
        if (rooms.length === furthest) return undefined;

        const into = sideToward(next, at);
        out = through[0] === into ? through[1] : through[0];
        rooms.push({ room: next, ways: [into, out] });
        at = next;
    }
    return rooms;
};

/**
 * The run of tunnels a room is part of, named alike by every room of it: those in a row with one way through each and no door
 * between them, cut into runs of a length that dips. Undefined where it is part of none.
 */
export const tunnelRunAt = (plan: RunPlan, room: ChunkCoordinates): RunRoom[] | undefined => {
    const through = plan.throughOf(room);
    if (!through) return undefined;

    const [before, after] = through.map((side) => followed(plan, room, side));
    if (!before || !after) return undefined;

    const turned = (rooms: RunRoom[]): RunRoom[] =>
        rooms.map(({ room: each, ways: [into, out] }): RunRoom => ({ room: each, ways: [out, into] })).reverse();
    const row = [...turned(before), { room, ways: through }, ...after];
    const isTurned = chunkKey(row[0].room) > chunkKey(row[row.length - 1].room);
    const whole = isTurned ? turned(row) : row;
    const { least, most } = dipConfig.run;
    const runs = Math.ceil(whole.length / most);
    const cutAt = (run: number) => Math.round((run * whole.length) / runs);
    const index = whole.findIndex((each) => chunkKey(each.room) === chunkKey(room));
    const run = Array.from({ length: runs }, (_, each) => each).find((each) => index < cutAt(each + 1)) ?? 0;
    const rooms = whole.slice(cutAt(run), cutAt(run + 1));
    return rooms.length >= least ? rooms : undefined;
};
