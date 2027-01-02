import type { Vec2 } from '../types/geometry';

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

/** The smoothstep curve over a fraction `t` in `[0, 1]`: flat at both ends. Unclamped. */
export const smoothFraction = (t: number) => t * t * (3 - 2 * t);

/** The `t` whose {@link smoothFraction} is `value`, both from 0 to 1. */
export const inverseSmoothFraction = (value: number) => 0.5 - Math.sin(Math.asin(1 - 2 * value) / 3);

export const smoothstep = (edge0: number, edge1: number, value: number) =>
    smoothFraction(clamp((value - edge0) / (edge1 - edge0), 0, 1));

/** Frame-rate independent blend factor for exponential smoothing at `ratePerSecond`. */
export const dampFactor = (ratePerSecond: number, deltaSeconds: number) => 1 - Math.exp(-ratePerSecond * deltaSeconds);

/** Two numbers as a span, the lower first. */
export const spanOf = (a: number, b: number): Vec2 => [Math.min(a, b), Math.max(a, b)];

/** The middle of a span. */
export const middleOfSpan = ([from, to]: Readonly<Vec2>): number => (from + to) / 2;

/** How far below its ends a slack line hangs `t` of the way along, `sag` in its middle. */
export const sagAt = (sag: number, t: number): number => sag * 4 * t * (1 - t);

/** Rounds to centimetres, which keeps saved layouts compact. */
export const toCentimetres = (metres: number) => Math.round(metres * 100) / 100;

/** A whole turn, in radians. */
export const turnRound = Math.PI * 2;

/** The shorter way round from one angle to another, from −π to π. */
export const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** What is left of `value` past the last whole `by` below it: from 0 up to `by`, for a value under 0 too. */
export const floorMod = (value: number, by: number): number => ((value % by) + by) % by;

/** From `from` to `to` in `count` even steps, both ends among them. */
export const evenly = (from: number, to: number, count: number): number[] =>
    Array.from({ length: count + 1 }, (_, index) => lerp(from, to, index / count));
