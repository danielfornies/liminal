import type { ChunkCoordinates } from '../types/world';
import { chunkKey } from './chunkKeys';

/** The rooms over the clouds and at the foot of the sky, and how the lanes run between them. */
export type SkyLanes = {
    rooms: ReadonlyMap<string, ChunkCoordinates>;
    /** The rooms a lane runs on to from a room. */
    lanesFrom: (room: ChunkCoordinates) => ChunkCoordinates[];
    /** Whether a room stands on the ground: it holds one great climb and no more. */
    isFoot: (room: ChunkCoordinates) => boolean;
    /** Whether a room is where the walk comes in to the sky or leaves it. */
    leadsOut: (room: ChunkCoordinates) => boolean;
    /** Whether two rooms on the ground lie near enough in height to walk between. */
    meet: (a: ChunkCoordinates, b: ChunkCoordinates) => boolean;
    /** How well the walk runs on from a foot to a room beside it, where the lanes lead equally far from each. */
    onward: (foot: ChunkCoordinates, beyond: ChunkCoordinates) => number;
};

/** The rooms no way is laid to, by key, and the one room each foot of the sky climbs to, by theirs. */
export type SkyWalk = { cut: ReadonlySet<string>; ascents: ReadonlyMap<string, string> };

/** How many rooms over the clouds can be walked to from each, by key, without coming down to the ground. */
const roomsInReach = ({ rooms, lanesFrom, isFoot }: SkyLanes): Map<string, number> => {
    const reach = new Map<string, number>();
    for (const [start, first] of rooms) {
        if (reach.has(start) || isFoot(first)) continue;

        const together = new Set([start]);
        const walked = [first];
        for (const room of walked)
            for (const beyond of lanesFrom(room)) {
                const key = chunkKey(beyond);
                if (together.has(key) || isFoot(beyond)) continue;

                together.add(key);
                walked.push(beyond);
            }
        for (const key of together) reach.set(key, together.size);
    }
    return reach;
};

/**
 * The walk over the clouds with no dead end in it: each foot of the sky climbs to where the lanes lead furthest, and a
 * stretch of a lane that would stop in the air is left out, back to where two ways meet.
 */
export const layoutSkyWalk = (lanes: SkyLanes): SkyWalk => {
    const { rooms, lanesFrom, isFoot, leadsOut, meet, onward } = lanes;
    const reach = roomsInReach(lanes);
    const ascents = new Map<string, string>();
    for (const [key, foot] of rooms) {
        if (!isFoot(foot)) continue;

        const reachOf = (room: ChunkCoordinates) => reach.get(chunkKey(room)) ?? 0;
        const [best] = lanesFrom(foot)
            .filter((beyond) => !isFoot(beyond))
            .sort((a, b) => reachOf(b) - reachOf(a) || onward(foot, b) - onward(foot, a));
        if (best) ascents.set(key, chunkKey(best));
    }
    const isWalked = (a: ChunkCoordinates, b: ChunkCoordinates): boolean => {
        const [footA, footB] = [isFoot(a), isFoot(b)];
        if (footA && footB) return meet(a, b);
        if (footA) return ascents.get(chunkKey(a)) === chunkKey(b);
        return !footB || ascents.get(chunkKey(b)) === chunkKey(a);
    };

    const cut = new Set<string>();
    const waysFrom = (room: ChunkCoordinates) =>
        lanesFrom(room).filter((beyond) => !cut.has(chunkKey(beyond)) && isWalked(room, beyond));
    const left = [...rooms.values()];
    for (const room of left) {
        const key = chunkKey(room);
        if (cut.has(key)) continue;

        const ways = waysFrom(room);
        if (ways.length + (leadsOut(room) ? 1 : 0) > 1) continue;

        cut.add(key);
        left.push(...ways);
    }
    return { cut, ascents };
};
