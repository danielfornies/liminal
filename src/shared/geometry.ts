import type { Rect, Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import { clamp } from './math';
import { expandRect, rectOf } from './rect';

/** Straight-line distance between two points on the floor plane. */
export const distanceBetween = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The point of segment `a`–`b` nearest to `p`. */
export const closestOnSegment = ([x, z]: Vec2, a: Vec2, b: Vec2): Vec2 => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq > 1e-12 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / lengthSq, 0, 1) : 0;
    return [a[0] + dx * t, a[1] + dz * t];
};

/** Distance from `point` to the segment `from`–`to`. */
export const distanceToSegment = (point: Vec2, from: Vec2, to: Vec2): number =>
    distanceBetween(point, closestOnSegment(point, from, to));

/** `chain` with the points it can lose within `tolerance` of it dropped. */
export const simplifyPath = (chain: readonly Vec2[], tolerance: number): Vec2[] => {
    if (chain.length < 3) return [...chain];

    let [farthest, index] = [0, 0];
    for (let i = 1; i < chain.length - 1; i++) {
        const distance = distanceToSegment(chain[i], chain[0], chain[chain.length - 1]);
        if (distance > farthest) [farthest, index] = [distance, i];
    }
    if (farthest <= tolerance) return [chain[0], chain[chain.length - 1]];

    return [
        ...simplifyPath(chain.slice(0, index + 1), tolerance).slice(0, -1),
        ...simplifyPath(chain.slice(index), tolerance),
    ];
};

/** Even-odd test: whether `p` lies inside the outline. */
export const pointInPolygon = ([x, z]: Vec2, points: readonly Vec2[]): boolean => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, zi] = points[i];
        const [xj, zj] = points[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
};

/** The smallest rect around some points. */
export const boundsOf = (points: readonly Vec2[]): Rect => {
    const xs = points.map(([x]) => x);
    const zs = points.map(([, z]) => z);
    return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
};

/** The floor a collider covers, as a rect. A box is its own rect. */
export const colliderBounds = (collider: Collider): Rect => {
    switch (collider.shape) {
        case 'box':
            return collider;
        case 'circle': {
            const [x, z] = collider.center;
            return expandRect(rectOf(x, z, x, z), collider.radius);
        }
        case 'segment': {
            const [[ax, az], [bx, bz]] = [collider.from, collider.to];
            return expandRect(rectOf(ax, az, bx, bz), collider.radius);
        }
        case 'polygon':
            return boundsOf(collider.points);
    }
};

/** Where `across` and `along` of a flat thing turned by `yaw` fall, as an offset on the floor plan. */
export const turnedOffset = (yaw: number, across: number, along: number): Vec2 => [
    across * Math.cos(yaw) + along * Math.sin(yaw),
    -across * Math.sin(yaw) + along * Math.cos(yaw),
];

export const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** How far apart two points stand on the floor plan, whatever their heights. */
export const groundDistance = (a: Vec3, b: Vec3): number => distanceBetween([a[0], a[2]], [b[0], b[2]]);

/** The heading from one point to another, measured from +x towards +z, as flights and trails take it. */
export const headingTo = (from: Vec2, to: Vec2): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

/** The yaw that turns something facing +z at `from` towards `to`. */
export const yawTo = (from: Vec2, to: Vec2): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** The parts of `range` outside every one of `gaps`, but for slivers. */
export const outsideOf = ([start, end]: Vec2, gaps: readonly Vec2[]): Vec2[] => {
    const pieces: Vec2[] = [];
    let cursor = start;
    for (const [from, to] of [...gaps].sort((a, b) => a[0] - b[0])) {
        if (to <= cursor || from >= end) continue;

        if (from > cursor) pieces.push([cursor, from]);
        cursor = Math.max(cursor, to);
    }
    if (cursor < end) pieces.push([cursor, end]);
    return pieces.filter(([from, to]) => to - from > 0.05);
};
