import type { Vec2, Vec3 } from '../types/geometry';

/** `b`, `by` times over, added to `a`. */
export const plus = (a: Vec3, b: Vec3, by = 1): Vec3 => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];

export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const times = (a: Vec3, factor: number): Vec3 => [a[0] * factor, a[1] * factor, a[2] * factor];

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

/** `v` a metre long, or `v` itself if it has no length. */
export const unit = (v: Vec3): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
};

export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

/** The middle of a handful of points. */
export const middleOf = (points: readonly Vec3[]): Vec3 =>
    times(
        points.reduce((sum, point) => plus(sum, point), [0, 0, 0]),
        1 / points.length,
    );

/** The point `t` of the way along `path`, from 0 to 1, each of its stretches counting alike. */
export const alongPath = (path: readonly Vec3[], t: number): Vec3 => {
    const scaled = t * (path.length - 1);
    const index = Math.min(path.length - 2, Math.floor(scaled));
    return lerp3(path[index], path[index + 1], scaled - index);
};

/** The point at `angle` on a level circle of `radius` round the vertical, `y` up. */
export const onCircle = (angle: number, radius: number, y: number): Vec3 => [
    Math.cos(angle) * radius,
    y,
    Math.sin(angle) * radius,
];

/** The place on the floor plane under a point. */
export const toPlan = ([x, , z]: Vec3): Vec2 => [x, z];
