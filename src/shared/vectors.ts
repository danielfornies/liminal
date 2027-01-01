import type { Vec2, Vec3 } from '../types/geometry';
import { lerp, sagAt } from './math';

/** `b`, `by` times over, added to `a`. */
export const plus = (a: Vec3, b: Vec3, by = 1): Vec3 => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];

export const minus = (a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const times = (a: Vec3, factor: number): Vec3 => [a[0] * factor, a[1] * factor, a[2] * factor];

export const dot = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The length of a vector: `Math.hypot` without its care for overflow, several times faster. */
export const length3 = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

/** Straight-line distance between two points in space. */
export const distance3 = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const cross = (a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

/** `v` a metre long, or `v` itself if it has no length. */
export const unit = (v: Readonly<Vec3>): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
};

export const lerp3 = (a: Readonly<Vec3>, b: Readonly<Vec3>, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

/** The point `t` of the way along a line slung from `a` to `b`, hanging `sag` metres lower in its middle. */
export const slungAt = (a: Readonly<Vec3>, b: Readonly<Vec3>, sag: number, t: number): Vec3 => [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t) - sagAt(sag, t),
    lerp(a[2], b[2], t),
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

/** The lowest and the highest corner of the box with two points at its opposite corners, as a mesh's `box` takes them. */
export const boxCorners = (a: Readonly<Vec3>, b: Readonly<Vec3>): [Vec3, Vec3] => [
    [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
    [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
];

/** The point `y` up over a place on the floor plane. */
export const raised = ([x, z]: Readonly<Vec2>, y: number): Vec3 => [x, y, z];

/** The place on the floor plane under a point. */
export const toPlan = ([x, , z]: Readonly<Vec3>): Vec2 => [x, z];
