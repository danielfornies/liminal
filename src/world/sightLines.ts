import { worldConfig } from '../design/worldConfig';
import type { ChunkWalls } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side, sides } from '../types/world';
import { chunkAt, chunkKey, chunksBetween, neighborOf } from './chunkKeys';

const { chunkSize: size } = worldConfig;

/** What the eye may still see past an opening: everything between two ways it looks, turning from the first to the second. */
type Cone = readonly [Vec2, Vec2];

/**
 * The eye's sight running through a chunk: `inside` a room, under its roof, or through the open air and over whatever
 * stands in it. From the open air it came last past a wall that reaches up to the world height `over`.
 */
type Look = {
    chunk: ChunkCoordinates;
    from?: Side;
    cone?: Cone;
    depth: number;
    through: { kind: 'room' } | { kind: 'air'; over: number };
};

const openAir = { kind: 'air', over: Number.NEGATIVE_INFINITY } as const;

/** What {@link chunksInSight} goes by: the eye, and the walls of the chunk with a key, where one is built. */
type Scenery = { eye: Vec3; wallsOf: (key: string) => ChunkWalls | undefined };

/** An eye nearer the line of an edge than this, in metres, sees all that its cone holds past it. */
const nearEdge = 0.6;

/** Further from the eye than any chunk is built, in chunks. */
const farthest = worldConfig.loadRadius * 2 + 2;

const cross = ([ax, az]: Vec2, [bx, bz]: Vec2): number => ax * bz - az * bx;

/** The ends of the stretch `gap` of the edge on `side` of `chunk`, on the floor plane, and how far from `eye` its line runs. */
const stretchOf = ({ x, z }: ChunkCoordinates, side: Side, [start, end]: Vec2, [ex, , ez]: Vec3) => {
    const [left, top] = [x * size, z * size];
    if (side === 'n' || side === 's') {
        const line = side === 'n' ? top : top + size;
        return { away: Math.abs(line - ez), ends: [start, end].map((along): Vec2 => [left + along - ex, line - ez]) };
    }
    const line = side === 'w' ? left : left + size;
    return { away: Math.abs(line - ex), ends: [start, end].map((along): Vec2 => [line - ex, top + along - ez]) };
};

/** What of `cone` passes through the stretch `gap` of an edge; undefined where none of it does. */
const narrowed = (look: Look, side: Side, gap: Vec2, eye: Vec3): { cone?: Cone } | undefined => {
    const { away, ends } = stretchOf(look.chunk, side, gap, eye);
    if (away < nearEdge) return { cone: look.cone };

    const [first, last] = cross(ends[0], ends[1]) >= 0 ? ends : [ends[1], ends[0]];
    if (!look.cone) return { cone: [first, last] };

    const [from, to] = look.cone;
    if (cross(from, last) <= 0 || cross(first, to) <= 0) return undefined;
    return { cone: [cross(from, first) > 0 ? first : from, cross(last, to) > 0 ? last : to] };
};

/** Whether any of a chunk with `walls` shows in `look`: a building the sight passes over, only where its roof might. */
const shows = ({ through }: Look, { roof }: ChunkWalls, [, height]: Vec3): boolean =>
    through.kind === 'room' ||
    roof === undefined ||
    roof.pierced ||
    height > through.over ||
    roof.height > through.over;

/** Every way the sight of `look` runs on past `side` of a chunk with `walls`, into one that is a room or is not. */
const waysPast = (look: Look, side: Side, walls: ChunkWalls, isRoomBeyond: boolean, eye: Vec3) => {
    const { gap, top } = walls[side];
    const inRoom = look.through.kind === 'room';
    const entered = gap && (inRoom || walls.roof === undefined) && narrowed(look, side, gap, eye);
    const ways: Pick<Look, 'cone' | 'through'>[] = [];
    if (entered && isRoomBeyond) ways.push({ ...entered, through: { kind: 'room' } });
    if (entered && inRoom && !isRoomBeyond) ways.push({ ...entered, through: openAir });
    // Out of the open air, and out of a skylight, it runs on over every wall there is.
    if (look.through.kind === 'air' || walls.roof?.pierced) {
        const past = narrowed(look, side, [0, size], eye);
        const over = look.through.kind === 'air' && walls.roof ? look.through.over : top;
        if (past) ways.push({ ...past, through: { kind: 'air', over } });
    }
    return ways;
};

/**
 * Every way the sight of `look` runs on past `side` of a chunk that is not built. Nothing is known of its walls, and the
 * stand-in there may hide less than they will, so nothing in it stops the sight. A room `beyond` is seen into through its own
 * way in.
 */
const waysPastUnbuilt = (look: Look, side: Side, beyond: ChunkWalls | undefined, eye: Vec3) => {
    const past = narrowed(look, side, [0, size], eye);
    if (!past) return [];

    const ways: Pick<Look, 'cone' | 'through'>[] = [
        { ...past, through: look.through.kind === 'air' ? look.through : openAir },
    ];
    const gap = beyond?.roof && beyond[oppositeSide[side]].gap;
    const entered = gap && narrowed(look, side, gap, eye);
    if (entered) ways.push({ ...entered, through: { kind: 'room' } });
    return ways;
};

/**
 * The keys of the chunks some part of which might be seen from `eye`. The sight is followed from chunk to chunk, through
 * the openings between rooms and over whatever stands in the open. A wall out of doors rises past the roof behind it, so
 * a building there is seen into through its ways in alone, unless the eye stands higher than its walls. What is built behind
 * a chunk that is not is seen past it, or it would vanish until that one comes.
 */
export const chunksInSight = ({ eye, wallsOf }: Scenery): Set<string> => {
    const chunk = chunkAt(eye[0], eye[2], size);
    const roof = wallsOf(chunkKey(chunk))?.roof;
    const seen = new Set<string>([chunkKey(chunk)]);
    const isInRoom = roof !== undefined && eye[1] < roof.height;
    const looks: Look[] = [{ chunk, depth: 0, through: isInRoom ? { kind: 'room' } : openAir }];
    for (let look = looks.pop(); look; look = looks.pop()) {
        const walls = wallsOf(chunkKey(look.chunk));
        // Nothing is built behind one so far off.
        if (!walls && chunksBetween(look.chunk, chunk) > worldConfig.loadRadius + 0.5) continue;

        if (walls && shows(look, walls, eye)) seen.add(chunkKey(look.chunk));
        if (look.depth >= farthest) continue;

        for (const side of sides) {
            if (side === look.from) continue;

            const beyond = neighborOf(look.chunk, side);
            const wallsBeyond = wallsOf(chunkKey(beyond));
            const ways = walls
                ? waysPast(look, side, walls, wallsBeyond?.roof !== undefined, eye)
                : waysPastUnbuilt(look, side, wallsBeyond, eye);
            for (const way of ways)
                looks.push({ ...way, chunk: beyond, from: oppositeSide[side], depth: look.depth + 1 });
        }
    }
    return seen;
};
