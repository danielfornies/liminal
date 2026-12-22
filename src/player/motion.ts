import type { Vec2 } from '../types/geometry';

/**
 * The value at `at` of a curve through `keys` (`[time, value]`, in order of time), held at the first and
 * last beyond them. It flows through each key without stopping there, yet never swings past one: a body moving
 * through poses rather than from pose to pose (a monotone cubic, after Fritsch and Carlson).
 */
export const curveThrough = (keys: readonly Vec2[], at: number): number => {
    const next = keys.findIndex(([time]) => time > at);
    if (next === -1) return keys[keys.length - 1][1];
    if (next === 0) return keys[0][1];

    const [t0, v0] = keys[next - 1];
    const [t1, v1] = keys[next];
    const span = t1 - t0;
    const t = (at - t0) / span;
    const m0 = slopeAt(keys, next - 1);
    const m1 = slopeAt(keys, next);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * span * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * span * m1;
};

/** The slope of the curve through key `index`: flat at the ends and where it turns, never so steep it overshoots. */
const slopeAt = (keys: readonly Vec2[], index: number): number => {
    if (index === 0 || index === keys.length - 1) return 0;

    const [ta, va] = keys[index - 1];
    const [tb, vb] = keys[index];
    const [tc, vc] = keys[index + 1];
    const before = (vb - va) / (tb - ta);
    const after = (vc - vb) / (tc - tb);
    if (before * after <= 0) return 0;

    const slope = (before * (tc - tb) + after * (tb - ta)) / (tc - ta);
    const steepest = 3 * Math.min(Math.abs(before), Math.abs(after));
    return Math.sign(slope) * Math.min(Math.abs(slope), steepest);
};

/**
 * A slow, uneven wander between about -1 and 1 over `seconds`, never repeating: a head that is never quite
 * still. Each `strand` wanders its own way.
 */
export const wander = (seconds: number, strand: number): number => {
    const offset = strand * 2.39;
    return (
        0.5 * Math.sin(seconds * 0.31 + offset) +
        0.3 * Math.sin(seconds * 0.73 + offset * 1.7) +
        0.2 * Math.sin(seconds * 1.37 + offset * 2.3)
    );
};
