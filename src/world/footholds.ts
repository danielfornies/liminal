import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import type { WorldPhysics } from './WorldPhysics';

/** The physics' questions about where something may stand. */
type Ground = Pick<WorldPhysics, 'floorAt' | 'isAnyBlocked'>;

/** Metres between the steps of a walk, and how far a floor may lie above or below where the walk set out. */
const stride = 0.4;
const levelWithin = 0.3;

/** The unit vector `[x, z]` along the floor that `yaw` looks along. */
export const headingOf = (yaw: number): Vec2 => [-Math.sin(yaw), -Math.cos(yaw)];

/**
 * The places a body could walk to in a straight line from `from` along `direction`, a step apart and as far as
 * `furthest` metres: up to a wall, water, a stair, or a floor on another level.
 */
export const walkOut = (ground: Ground, [x, y, z]: Vec3, direction: Vec2, furthest: number): Vec3[] => {
    const places: Vec3[] = [];
    for (let distance = 1; distance <= furthest; distance += stride) {
        const point: Vec2 = [x + direction[0] * distance, z + direction[1] * distance];
        const under = ground.floorAt(point, y);
        if (under.water || Math.abs(under.height - y) > levelWithin) break;
        if (ground.isAnyBlocked([point], y, undefined, 0.35)) break;

        places.push([point[0], under.height, point[1]]);
    }
    return places;
};

/** How much floor lies open round something that stands in the way, so that a body passes it on every side. */
export const roomRound = 1.15;

/** How uneven a wood's floor or a drift of snow is where someone can still lie on it (`hasRoomRound`). */
export const roughGround = [0.17, 0.4] as const;

/**
 * Whether there is `roomRound` metres of open, dry and even floor all round `feet`, and height for `height`
 * metres, so whatever stands there never narrows the way past it. `uneven` is how far the floor may rise or fall
 * close by and at the edge: as little as under a roof, or as much as `roughGround`.
 */
export const hasRoomRound = (
    ground: Ground,
    [x, y, z]: Vec3,
    height: number,
    uneven: readonly [close: number, edge: number] = [0.05, 0.2],
): boolean => {
    if (ground.isAnyBlocked([[x, z]], y, height, roomRound)) return false;

    for (const [radius, most] of [
        [0.3, uneven[0]],
        [roomRound, uneven[1]],
    ])
        for (let index = 0; index < 8; index++) {
            const angle = (index / 8) * Math.PI * 2;
            const under = ground.floorAt([x + Math.cos(angle) * radius, z + Math.sin(angle) * radius], y);
            if (under.water || under.downhill || Math.abs(under.height - y) > most) return false;
        }
    return true;
};

/** Whether the segment `from`–`to` crosses `rect`. */
const crosses = (rect: Rect, from: Vec2, to: Vec2): boolean => {
    let [enter, leave] = [0, 1];
    for (const [start, end, low, high] of [
        [from[0], to[0], rect.x0, rect.x1],
        [from[1], to[1], rect.z0, rect.z1],
    ]) {
        const along = end - start;
        if (Math.abs(along) < 1e-9) {
            if (start < low || start > high) return false;
            continue;
        }
        const [a, b] = [(low - start) / along, (high - start) / along];
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
    }
    return enter <= leave;
};

/**
 * Whether walls hide everything within `radius` of `at` from an eye at `eye`. Only a room's walls count, which run
 * from floor to ceiling: furniture, rails and glass hide nothing for sure.
 */
export const hiddenByWalls = (colliders: readonly Collider[], eye: Vec3, at: Vec3, radius: number): boolean => {
    const [low, high] = [Math.min(eye[1], at[1]), Math.max(eye[1], at[1] + worldConfig.bodyHeight)];
    const walls = colliders.filter(
        (collider): collider is Collider & { shape: 'box' } =>
            collider.shape === 'box' &&
            collider.wall === true &&
            !collider.showsBeyond &&
            (collider.bottom ?? Number.NEGATIVE_INFINITY) <= low + 0.1 &&
            (collider.top ?? Number.POSITIVE_INFINITY) >= high,
    );
    const from: Vec2 = [eye[0], eye[2]];
    const middle: Vec2 = [at[0], at[2]];
    const distance = distanceBetween(from, middle);
    if (!walls.length || distance < radius) return false;

    const across: Vec2 = [(middle[1] - from[1]) / distance, (from[0] - middle[0]) / distance];
    const lines = Math.ceil(radius / 0.12);
    for (let line = -lines; line <= lines; line++) {
        const aside = (line / lines) * radius;
        const to: Vec2 = [middle[0] + across[0] * aside, middle[1] + across[1] * aside];
        if (!walls.some((wall) => crosses(wall, from, to))) return false;
    }
    return true;
};
