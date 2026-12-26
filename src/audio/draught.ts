import { smoothstep } from '../shared/math';

/** The slow breaths a draught is made of, out of step with one another: how long each lasts in seconds, and its share. */
const breaths = [
    { seconds: 53, share: 0.5 },
    { seconds: 31, share: 0.3 },
    { seconds: 19, share: 0.2 },
] as const;

/**
 * How much of a draught goes through a building `seconds` in, from 0 to 1. It rises for a while, falls again, and more
 * than half the time there is none: a wind that never lets up under a roof sounds like a machine left running.
 */
export const draughtAt = (seconds: number): number => {
    const breath = breaths.reduce(
        (sum, breathing, index) =>
            sum + breathing.share * Math.sin((2 * Math.PI * seconds) / breathing.seconds + index),
        0,
    );
    return smoothstep(0.05, 0.85, breath);
};
