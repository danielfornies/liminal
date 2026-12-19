import { clamp } from '../shared/math';

/** How feet wet from the water dry off as they walk on: a little with each step, and slowly as time passes. */
export const drying = {
    /** How wet the feet come out of water `depth` metres deep; above 1 they stay wet for longer. */
    soaked: (depth: number) => clamp(0.75 + depth * 0.6, 0, 1.25),
    /** A puddle stepped in wets them a little. */
    puddle: 0.4,
    /** The share of their wetness the feet keep after each step. */
    perStep: 0.93,
    /** Seconds over which they dry to about a third standing still. */
    seconds: 70,
    /** Below this they are dry. */
    dry: 0.03,
} as const;

/** How wet the feet are: soaked wading, wetted by puddles, drying off step by step on the floors beyond. */
export class WetFeet {
    private wet = 0;

    /** From 0 (dry) to 1 (just out of the water). */
    get wetness(): number {
        return Math.min(1, this.wet);
    }

    /** Standing in water `depth` deep, 0 out of it, for `deltaSeconds`. */
    update(depth: number, deltaSeconds: number): void {
        if (depth > 0) {
            this.wet = Math.max(this.wet, drying.soaked(depth));
            return;
        }
        this.wet *= Math.exp(-deltaSeconds / drying.seconds);
        if (this.wet < drying.dry) this.wet = 0;
    }

    /** A step out of the water, `puddle` if into one, wetting the feet; how wet the foot was as it came down. */
    step(puddle: boolean): number {
        if (puddle) this.wet = Math.max(this.wet, drying.puddle);
        const wetness = this.wetness;
        this.wet *= drying.perStep;
        if (this.wet < drying.dry) this.wet = 0;
        return wetness;
    }
}
