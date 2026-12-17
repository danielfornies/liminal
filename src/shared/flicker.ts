import { hashUnit } from './random';

/** Brightness factor of a faulty fluorescent tube: steady, broken by bursts of rapid flicker. */
export const flickerFactor = (seconds: number, seed: number): number => {
    const inBurst = hashUnit(seed, Math.floor(seconds * 0.7)) < 0.35;
    if (!inBurst) return 1;

    return hashUnit(seed, Math.floor(seconds * 14)) < 0.5 ? 0.12 : 1;
};
