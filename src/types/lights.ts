/**
 * How a light's brightness, and sometimes its colour, changes over time. Shared by the point lights that
 * follow fixtures and by the emissive surfaces of those fixtures, so both always agree.
 */
export type LightBehavior =
    | { kind: 'steady' }
    /** A failing fluorescent tube: steady, broken by bursts of rapid flicker. */
    | { kind: 'flicker' }
    /** A neon tube: a faint shimmer and, rarely, a stutter. */
    | { kind: 'buzz' }
    /** Embers or a candle: a restless, smooth wander. */
    | { kind: 'fire' }
    /** Slow breathing between `minimum` and full brightness. */
    | { kind: 'pulse'; periodSeconds: number; minimum: number }
    /** On for `duty` of every period, offset by `phase` (both fractions of a period). */
    | { kind: 'blink'; periodSeconds: number; duty: number; phase?: number }
    /** Steps through `colors`, holding each for one period. */
    | { kind: 'cycle'; periodSeconds: number; colors: readonly number[] };

export const steadyLight = { kind: 'steady' } as const satisfies LightBehavior;
