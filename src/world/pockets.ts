import { type ChunkCoordinates, sides } from '../types/world';
import { chunkKey, edgeKey, neighborOf } from './chunkKeys';

/** Rooms that hang from the rest by one way in, by chunk key, and the edge of that way. */
export type Pocket = { inside: Set<string>; way: string };

type Visit = { key: string; came?: string; side: number };

/**
 * The pockets among `rooms`, which are all within reach of one another through the edges that are open: every
 * group of rooms with a single way in, and no smaller such group inside it. Taking a pocket's `way` leaves no
 * way out but back.
 */
export const pocketsOf = (
    rooms: ReadonlyMap<string, ChunkCoordinates>,
    isOpen: (edge: string) => boolean,
): Pocket[] => {
    const neighborsOf = (key: string) =>
        sides.map((side) => {
            const chunk = rooms.get(key) as ChunkCoordinates;
            return { edge: edgeKey(chunk, side), to: chunkKey(neighborOf(chunk, side)) };
        });
    // A walk through every room in depth finds the edges that lie on no loop: those are the single ways.
    const order = new Map<string, number>();
    const lowest = new Map<string, number>();
    const single = new Set<string>();
    for (const start of rooms.keys()) {
        if (order.has(start)) continue;

        const stack: Visit[] = [{ key: start, side: 0 }];
        order.set(start, order.size);
        lowest.set(start, order.get(start) as number);
        for (let visit = stack.at(-1); visit; visit = stack.at(-1)) {
            const { key, came } = visit;
            const next = neighborsOf(key)[visit.side++];
            if (!next) {
                stack.pop();
                const parent = stack.at(-1);
                if (!parent || !came) continue;

                const low = lowest.get(key) as number;
                lowest.set(parent.key, Math.min(lowest.get(parent.key) as number, low));
                if (low > (order.get(parent.key) as number)) single.add(came);
                continue;
            }
            if (next.edge === came || !rooms.has(next.to) || !isOpen(next.edge)) continue;

            const met = order.get(next.to);
            if (met !== undefined) {
                lowest.set(key, Math.min(lowest.get(key) as number, met));
                continue;
            }
            order.set(next.to, order.size);
            lowest.set(next.to, order.get(next.to) as number);
            stack.push({ key: next.to, came: next.edge, side: 0 });
        }
    }
    // Rooms joined without the single ways are groups; one that a single way alone reaches is a pocket.
    const pockets: Pocket[] = [];
    const grouped = new Set<string>();
    for (const start of rooms.keys()) {
        if (grouped.has(start)) continue;

        const inside = new Set([start]);
        const ways = new Set<string>();
        for (const key of inside)
            for (const { edge, to } of neighborsOf(key)) {
                if (!rooms.has(to) || !isOpen(edge)) continue;

                if (single.has(edge)) ways.add(edge);
                else inside.add(to);
            }
        for (const key of inside) grouped.add(key);
        if (ways.size === 1) pockets.push({ inside, way: [...ways][0] });
    }
    return pockets;
};
