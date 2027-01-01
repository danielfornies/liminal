import type { Axis, Rect, Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import { clamp } from './math';
import { expandRect, rectOf } from './rect';

/** Straight-line distance between two points on the floor plane. */
export const distanceBetween = (a: Readonly<Vec2>, b: Readonly<Vec2>): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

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

/** Points along the cubic from `p0` to `p3` that leaves towards `p1` and arrives from `p2`. */
export const cubicPath = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, segments = 20): Vec2[] =>
    Array.from({ length: segments + 1 }, (_, index) => {
        const t = index / segments;
        const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
        return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
    });

/** The part of a convex outline on the near side of one line across it, where `inside` is at least 0. */
export const clippedBy = (outline: readonly Vec2[], inside: (point: Vec2) => number): Vec2[] =>
    outline.flatMap((point, index) => {
        const next = outline[(index + 1) % outline.length];
        const [here, there] = [inside(point), inside(next)];
        const kept = here >= 0 ? [point] : [];
        return here >= 0 === there >= 0 ? kept : [...kept, lerp2(point, next, here / (here - there))];
    });

/** What of a convex outline lies within a rect: nothing, or an outline of fewer than three corners, where none does. */
export const clippedTo = (outline: readonly Vec2[], { x0, z0, x1, z1 }: Rect): Vec2[] => {
    const halves: [axis: 0 | 1, limit: number, sign: 1 | -1][] = [
        [0, x0, 1],
        [0, x1, -1],
        [1, z0, 1],
        [1, z1, -1],
    ];
    return halves.reduce<Vec2[]>(
        (points, [axis, limit, sign]) => clippedBy(points, (point) => (point[axis] - limit) * sign),
        [...outline],
    );
};

/** The stretch of the line `from`–`to` within a rect, as shares of its length; undefined where none is. */
export const shareWithin = (from: Vec2, to: Vec2, { x0, z0, x1, z1 }: Rect): Vec2 | undefined => {
    let [enter, leave] = [0, 1];
    for (const [axis, low, high] of [
        [0, x0, x1],
        [1, z0, z1],
    ] as const) {
        const delta = to[axis] - from[axis];
        if (Math.abs(delta) < 1e-9) {
            if (from[axis] < low || from[axis] > high) return undefined;
            continue;
        }
        const [first, second] = [(low - from[axis]) / delta, (high - from[axis]) / delta];
        enter = Math.max(enter, Math.min(first, second));
        leave = Math.min(leave, Math.max(first, second));
    }
    return leave > enter ? [enter, leave] : undefined;
};

export const lerp2 = (a: Readonly<Vec2>, b: Readonly<Vec2>, t: number): Vec2 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
];

/** Halfway from one point to another. */
export const midpoint = (a: Readonly<Vec2>, b: Readonly<Vec2>): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** How far apart two points stand on the floor plan, whatever their heights. */
export const groundDistance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** The point `distance` metres from `origin` in direction `angle`. */
export const polar = (origin: Readonly<Vec2>, angle: number, distance: number): Vec2 => [
    origin[0] + Math.cos(angle) * distance,
    origin[1] + Math.sin(angle) * distance,
];

/** How far across and along `distance` metres in direction `angle` lead. */
export const polarOffset = (angle: number, distance: number): Vec2 => [
    Math.cos(angle) * distance,
    Math.sin(angle) * distance,
];

/** The heading from one point to another, measured from +x towards +z, as flights and trails take it. */
export const headingTo = (from: Readonly<Vec2>, to: Readonly<Vec2>): number =>
    Math.atan2(to[1] - from[1], to[0] - from[0]);

/** The yaw that turns something facing +z at `from` towards `to`. */
export const yawTo = (from: Readonly<Vec2>, to: Readonly<Vec2>): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** The yaw that looks along a heading. */
export const yawAlong = ([dx, dz]: Readonly<Vec2>): number => Math.atan2(-dx, -dz);

/** The unit vector `[x, z]` along the floor that `yaw` looks along. */
export const headingOf = (yaw: number): Vec2 => [-Math.sin(yaw), -Math.cos(yaw)];

/** `v` a metre long, or `v` itself if it has no length. */
export const unit2 = ([x, z]: Readonly<Vec2>): Vec2 => {
    const length = Math.hypot(x, z) || 1;
    return [x / length, z / length];
};

/** The unit vector that leads from one point to another. */
export const directionTo = (from: Readonly<Vec2>, to: Readonly<Vec2>): Vec2 =>
    unit2([to[0] - from[0], to[1] - from[1]]);

/** `v` turned a quarter, from +x towards +z. */
export const quarterTurned = ([x, z]: Readonly<Vec2>): Vec2 => [-z, x];

/** How sharply a path turns at `b` on its way from `a` to `c`, in radians, whichever way. */
export const turnAt = (a: Vec2, b: Vec2, c: Vec2): number =>
    Math.abs(
        Math.atan2(
            (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]),
            (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]),
        ),
    );

/** Points at most `step` metres apart along the straight legs through `corners`. */
export const pacedAlong = (corners: readonly Vec2[], step: number): Vec2[] =>
    corners.slice(1).reduce<Vec2[]>(
        (points, to, leg) => {
            const from = corners[leg];
            const steps = Math.max(1, Math.ceil(distanceBetween(from, to) / step));
            for (let index = 1; index <= steps; index++) points.push(lerp2(from, to, index / steps));
            return points;
        },
        [corners[0]],
    );

/** A point of the floor plane by its places along and across `axis`. */
export const onAxis = (axis: Axis, along: number, across: number): Vec2 =>
    axis === 'x' ? [along, across] : [across, along];

/** The four ways out from a point along the axes. */
export const compass: readonly Vec2[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

/** Which way the corners of a square lie from its middle, in order round it. */
export const cornersRound: readonly [x: 1 | -1, z: 1 | -1][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
];

/** Which way the corners of a square lie from its middle, row by row. */
export const cornersByRow: readonly [x: 1 | -1, z: 1 | -1][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
];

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

/** As much of a collider as stands on `floor`: the whole of it, a piece, or none. */
export const colliderWithin = (collider: Collider, floor: Rect): Collider[] => {
    if (collider.shape === 'circle') {
        const [x, z] = collider.center;
        return x >= floor.x0 && x <= floor.x1 && z >= floor.z0 && z <= floor.z1 ? [collider] : [];
    }
    if (collider.shape === 'segment') {
        const { from, to } = collider;
        const within = shareWithin(from, to, floor);
        if (!within) return [];

        return [{ ...collider, from: lerp2(from, to, within[0]), to: lerp2(from, to, within[1]) }];
    }
    if (collider.shape === 'polygon') {
        const points = clippedTo(collider.points, floor);
        return points.length > 2 ? [{ ...collider, points }] : [];
    }
    const kept = {
        x0: Math.max(collider.x0, floor.x0),
        z0: Math.max(collider.z0, floor.z0),
        x1: Math.min(collider.x1, floor.x1),
        z1: Math.min(collider.z1, floor.z1),
    };
    return kept.x1 > kept.x0 && kept.z1 > kept.z0 ? [{ ...collider, ...kept }] : [];
};

/** A vector over the floor turned `turns` quarter turns about the vertical, as a frame of the chunk's is. */
export const inTurnedFrame = ([x, z]: Vec2, turns: number): Vec2 => {
    const [cos, sin] = [Math.round(Math.cos((turns * Math.PI) / 2)), Math.round(Math.sin((turns * Math.PI) / 2))];
    return [x * cos + z * sin, z * cos - x * sin];
};
