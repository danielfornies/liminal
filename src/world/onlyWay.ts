import { type ChunkCoordinates, sides } from '../types/world';
import { chunkKey, edgeKey, neighborOf } from './chunkKeys';

/** The rooms round a line across the walk, by chunk key, and what is asked of them. */
export type Crossed = {
    rooms: ReadonlyMap<string, ChunkCoordinates>;
    /** Whether a room lies short of the line. */
    isBefore: (room: ChunkCoordinates) => boolean;
    isOpen: (edge: string) => boolean;
};

/** The rooms on either side once only one way leads over the line, and the edges to wall off for that. */
export type OnlyWay = { before: ReadonlySet<string>; after: ReadonlySet<string>; walls: string[] };

/** The rooms on foot from `start` among those that are `within`, never by the edge `shut`. */
const reachedFrom = (
    start: ChunkCoordinates,
    { rooms, isOpen }: Crossed,
    within: (key: string) => boolean,
    shut: string,
): Set<string> => {
    const reached = new Set([chunkKey(start)]);
    for (const key of reached) {
        const room = rooms.get(key);
        if (!room) continue;

        for (const side of sides) {
            const to = chunkKey(neighborOf(room, side));
            const edge = edgeKey(room, side);
            if (reached.has(to) || !rooms.has(to) || !within(to) || edge === shut || !isOpen(edge)) continue;

            reached.add(to);
        }
    }
    return reached;
};

/**
 * What to wall off for the way from the room `from`, short of a line across the walk, to the room `to` past it to be the only
 * one over that line. A room that could be reached only from the other side goes over to that side, so none is cut off.
 */
export const onlyWayBetween = (from: ChunkCoordinates, to: ChunkCoordinates, crossed: Crossed): OnlyWay => {
    const { rooms, isBefore, isOpen } = crossed;
    const side = sides.find((each) => chunkKey(neighborOf(from, each)) === chunkKey(to));
    const way = side ? edgeKey(from, side) : '';
    const isShort = (key: string) => {
        const room = rooms.get(key);
        return !!room && isBefore(room);
    };
    const near = reachedFrom(from, crossed, isShort, way);
    const after = reachedFrom(to, crossed, (key) => !near.has(key), way);
    const before = reachedFrom(from, crossed, (key) => !after.has(key), way);
    const walls = [...after].flatMap((key) => {
        const room = rooms.get(key);
        return room
            ? sides
                  .filter((each) => {
                      const beyond = chunkKey(neighborOf(room, each));
                      return rooms.has(beyond) && !after.has(beyond);
                  })
                  .map((each) => edgeKey(room, each))
                  .filter((edge) => edge !== way && isOpen(edge))
            : [];
    });
    return { before, after, walls };
};
