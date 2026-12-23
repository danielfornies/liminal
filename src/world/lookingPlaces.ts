import { lookedAtConfig } from '../design/lookedAt';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { Sight } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import type { Standing } from '../types/statue';
import type { ChunkCoordinates, Collider } from '../types/world';
import { chunkAt, chunkKey } from './chunkKeys';
import { roomRound } from './footholds';
import { mayStand, type StatueWorld } from './statuePlaces';

/** The room a thing is looked for in: where the dreamer comes in, and at what height. */
export type Entrance = { coordinates: ChunkCoordinates; at: Vec2; height: number };

const { chunkSize } = worldConfig;

/** Metres between the points of a line of sight, and how far behind a hung thing its wall may be. */
const step = 0.25;
const wallDepths = [0.05, 0.2, 0.4];
const axes: readonly Vec2[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];
/**
 * How far round it tries, in radians: from about the way in for a thing that stands free, and from straight out of
 * the wall for one against it.
 */
const freeSwings = [0.35, -0.35, 0.65, -0.65, 0.95, -0.95, 0];
const wallSwings = [0, 0.35, -0.35, 0.6, -0.6];

const along = ([x, z]: Vec2, [dx, dz]: Vec2, distance: number): Vec2 => [x + dx * distance, z + dz * distance];

const isWallAt = (walls: readonly Collider[], [x, z]: Vec2): boolean =>
    walls.some(
        (wall) => wall.shape === 'box' && wall.wall && x >= wall.x0 && x <= wall.x1 && z >= wall.z0 && z <= wall.z1,
    );

/**
 * Which ways a thing may be looked at from, and, where it hangs on or stands against a wall, which way that wall
 * faces: out from it or a little to one side, or, standing free, from about where the dreamer comes in.
 */
const facesOf = (walls: readonly Collider[], thing: Vec2, entrance: Vec2): { way: Vec2; wall?: Vec2 }[] => {
    const turned = (bearing: number, swing: number): Vec2 => [Math.sin(bearing + swing), Math.cos(bearing + swing)];
    const out = axes.filter(
        (way) =>
            wallDepths.some((depth) => isWallAt(walls, along(thing, way, -depth))) &&
            !isWallAt(walls, along(thing, way, 0.9)),
    );
    if (out.length)
        return out.flatMap((wall) =>
            wallSwings.map((swing) => ({ way: turned(Math.atan2(wall[0], wall[1]), swing), wall })),
        );

    const bearing = Math.atan2(entrance[0] - thing[0], entrance[1] - thing[1]);
    return freeSwings.map((swing) => ({ way: turned(bearing, swing) }));
};

/**
 * The share of the width of a thing that shows past someone standing at `at`, to an eye at `from`. A thing on a
 * wall is as wide as the wall runs; one standing free, as wide as it looks from there.
 */
export const shownPast = (from: Vec2, at: Vec2, { position: thing, radius }: Sight, wall?: Vec2): number => {
    const bearing = Math.atan2(thing[0] - from[0], thing[1] - from[1]);
    const bearingOf = ([x, z]: Vec2) => {
        const turn = Math.atan2(x - from[0], z - from[1]) - bearing;
        return Math.atan2(Math.sin(turn), Math.cos(turn));
    };
    const across: Vec2 = wall ? [wall[1], -wall[0]] : [Math.cos(bearing), -Math.sin(bearing)];
    const [low, high] = [bearingOf(along(thing, across, -radius)), bearingOf(along(thing, across, radius))].sort(
        (a, b) => a - b,
    );
    const distance = distanceBetween(from, at);
    if (distance >= distanceBetween(from, thing)) return 1;

    const half = Math.atan2(lookedAtConfig.shows.halfWidth, distance);
    const middle = bearingOf(at);
    const covered = Math.max(0, Math.min(high, middle + half) - Math.max(low, middle - half));
    return high > low ? 1 - covered / (high - low) : 0;
};

/** Whether nothing solid stands at eye height between `from` and `to`, for eyes on a floor at `feet`. */
const isClearBetween = ({ physics }: StatueWorld, from: Vec2, to: Vec2, feet: number): boolean => {
    const length = distanceBetween(from, to);
    const points = Array.from({ length: Math.floor(length / step) }, (_, index): Vec2 => {
        const share = ((index + 1) * step) / length;
        return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    });
    return !physics.isAnyBlocked(points, feet + 1.2, 0.5);
};

/**
 * What standing `distance` metres out along `way`, turned to the thing, would be like: where the feet go, and the
 * score of it, the lower the better, or none where nobody would stand so. It must be seen from behind or a little to
 * one side from the way in, with enough of the thing showing past it.
 */
function* judge(
    world: StatueWorld,
    sight: Sight,
    entrance: Entrance,
    { way, wall, distance }: { way: Vec2; wall?: Vec2; distance: number },
): Generator<void, { standing: Standing; score: number } | undefined> {
    const { position: thing, radius } = sight;
    const at = along(thing, way, distance);
    if (chunkKey(chunkAt(at[0], at[1], chunkSize)) !== chunkKey(entrance.coordinates)) return undefined;

    // How far it faces from straight away from the way in.
    const [ex, ez] = [at[0] - entrance.at[0], at[1] - entrance.at[1]];
    const turned = Math.acos(Math.max(-1, Math.min(1, -(ex * way[0] + ez * way[1]) / (Math.hypot(ex, ez) || 1))));
    const shown = shownPast(entrance.at, at, sight, wall);
    if (turned > lookedAtConfig.turned || shown < lookedAtConfig.shows.share) return undefined;

    const height = world.physics.floorAt(at, entrance.height).height;
    const feet: Standing['feet'] = [at[0], height, at[1]];
    if (!mayStand(world, feet)) return undefined;

    // Just short of the thing, on the side the dreamer sees it from.
    const seen = wall
        ? along(thing, wall, step)
        : along(
              thing,
              [
                  (entrance.at[0] - thing[0]) / (distanceBetween(entrance.at, thing) || 1),
                  (entrance.at[1] - thing[1]) / (distanceBetween(entrance.at, thing) || 1),
              ],
              radius + 0.1,
          );
    yield;
    if (!isClearBetween(world, at, wall ? seen : along(thing, way, radius + 0.1), height)) return undefined;

    yield;
    if (!isClearBetween(world, entrance.at, at, height) || !isClearBetween(world, entrance.at, seen, height))
        return undefined;

    return { standing: { feet, turn: Math.atan2(-way[0], -way[1]) }, score: turned - shown };
}

/**
 * Looks for where someone would stand to look at `sight`: turned to it at a distance to suit its size, on open floor
 * in its own room, where it and the thing past it are both in view from the way in. It yields between the places it
 * tries, so that a look can be spread over frames.
 * @param walls The colliders of the thing's room.
 */
export function* placeBefore(
    world: StatueWorld,
    sight: Sight,
    entrance: Entrance,
    walls: readonly Collider[],
): Generator<void, Standing | undefined> {
    const { clear, perRadius, aside, narrowest, widest } = lookedAtConfig.distance;
    const { position: thing, radius } = sight;
    if (radius < narrowest || radius > widest) return undefined;

    let best: { standing: Standing; score: number } | undefined;
    for (const face of facesOf(walls, thing, entrance.at)) {
        for (const offset of aside) {
            yield;
            const distance = Math.max(radius + clear + radius * perRadius + offset, roomRound + 0.05);
            const found = yield* judge(world, sight, entrance, { ...face, distance });
            if (!found) continue;

            if (!best || found.score < best.score) best = found;
            break;
        }
    }
    return best?.standing;
}
