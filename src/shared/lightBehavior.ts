import type { LightBehavior } from '../types/lights';
import { smoothFraction, smoothstep } from './math';
import { hashUnit } from './random';

/** Smooth noise over time in `[0, 1]`, one random value per second blended with its neighbours. */
const wander = (seconds: number, seed: number): number => {
    const whole = Math.floor(seconds);
    const t = seconds - whole;
    const eased = smoothFraction(t);
    return hashUnit(seed, whole) * (1 - eased) + hashUnit(seed, whole + 1) * eased;
};

/** How dark the hour has made the open air, from 0 by day to 1 in the dead of night: see {@link nightFalls}. */
let darkness = 0;

/** Says how dark the hour is, for the lamps that wait for it. The one clock of the dream says so (`rendering/DayClock.ts`). */
export const nightFalls = (level: number): void => {
    darkness = level;
};

/** How dark it is when the first lamps come on and when the last do, and how much darker it grows while one warms up. */
const lampsLit = { first: 0.36, last: 0.62, warms: 0.05 } as const;

/**
 * Brightness factor of a light at `seconds`, from 0 (dark) to about 1. Lights sharing a `seed` stay in step,
 * as the tubes and panels of one chunk do.
 */
export const lightLevel = (behavior: LightBehavior, seconds: number, seed: number): number => {
    switch (behavior.kind) {
        case 'steady':
        case 'cycle':
            return 1;
        case 'dusk': {
            const { first, last, warms } = lampsLit;
            const at = first + (last - first) * behavior.after;
            return smoothstep(at, at + warms, darkness);
        }
        case 'flicker': {
            const inBurst = hashUnit(seed, Math.floor(seconds * 0.7)) < 0.35;
            if (!inBurst) return 1;

            return hashUnit(seed, Math.floor(seconds * 14)) < 0.5 ? 0.12 : 1;
        }
        case 'buzz': {
            const shimmer = 0.96 + 0.04 * Math.sin(seconds * 120 + seed);
            const stutters = hashUnit(seed, Math.floor(seconds * 0.4)) < 0.12;
            const dropped = stutters && hashUnit(seed, Math.floor(seconds * 22)) < 0.45;
            return dropped ? 0.08 : shimmer;
        }
        case 'fire':
            return 0.62 + 0.28 * wander(seconds * 3.1, seed) + 0.1 * wander(seconds * 11.3, seed + 7);
        case 'burst': {
            const position = (seconds / behavior.periodSeconds + behavior.phase) % 1;
            const flare = smoothstep(0, 0.03, position) * smoothstep(0.42, 0.12, position);
            return (0.26 + 0.74 * flare) * (0.75 + 0.25 * wander(seconds * 9, seed));
        }
        case 'arc': {
            const crackling = hashUnit(seed, Math.floor(seconds * 1.1), 'arc') < 0.38;
            return crackling && hashUnit(seed, Math.floor(seconds * 26)) < 0.55 ? 1 : 0;
        }
        case 'pulse': {
            const wave = 0.5 + 0.5 * Math.sin((seconds / behavior.periodSeconds + hashUnit(seed)) * Math.PI * 2);
            return behavior.minimum + (1 - behavior.minimum) * wave;
        }
        case 'blink': {
            const position = (seconds / behavior.periodSeconds + (behavior.phase ?? 0)) % 1;
            const edge = 0.02;
            return smoothstep(0, edge, position) * smoothstep(behavior.duty, behavior.duty - edge, position);
        }
    }
};

/** The colour a light shows at `seconds`: its own, unless it cycles through others. */
export const lightColor = (behavior: LightBehavior, color: number, seconds: number, seed: number): number => {
    if (behavior.kind !== 'cycle' || behavior.colors.length === 0) return color;

    const step = Math.floor(seconds / behavior.periodSeconds + hashUnit(seed) * behavior.colors.length);
    return behavior.colors[step % behavior.colors.length];
};

/** Whether a behavior changes over time at all; steady lights need no per-frame work. */
export const isAnimated = (behavior: LightBehavior): boolean => behavior.kind !== 'steady';
