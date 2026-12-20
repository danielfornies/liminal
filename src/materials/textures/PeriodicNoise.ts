import { smoothFraction } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';

/**
 * Value noise that wraps at the texture border, so every texture built from it tiles seamlessly.
 * Coordinates are texture space `[0, 1)`; a period is the number of lattice cells across it.
 */
export class PeriodicNoise {
    /** Each lattice made so far, keyed by `periodU * latticeKeyStride + periodV`. */
    private readonly lattices = new Map<number, Float32Array>();

    constructor(private readonly seed: number) {}

    /** One octave in `[0, 1]`. */
    sample(u: number, v: number, periodU: number, periodV = periodU): number {
        const lattice = this.latticeFor(periodU, periodV);
        const x = u * periodU;
        const y = v * periodV;
        const xFloor = Math.floor(x);
        const yFloor = Math.floor(y);
        const tx = smoothFraction(x - xFloor);
        const ty = smoothFraction(y - yFloor);
        const x0 = wrap(xFloor, periodU);
        const y0 = wrap(yFloor, periodV);
        const x1 = (x0 + 1) % periodU;
        const y1 = (y0 + 1) % periodV;
        const a = lattice[y0 * periodU + x0];
        const b = lattice[y0 * periodU + x1];
        const c = lattice[y1 * periodU + x0];
        const d = lattice[y1 * periodU + x1];
        return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }

    /** Several octaves, each twice the frequency and half the amplitude of the last, in `[0, 1]`. */
    fractal(u: number, v: number, basePeriod: number, octaves: number, basePeriodV = basePeriod): number {
        let sum = 0;
        let amplitude = 0.5;
        let total = 0;
        for (let octave = 0; octave < octaves; octave++) {
            const factor = 2 ** octave;
            sum += amplitude * this.sample(u, v, basePeriod * factor, basePeriodV * factor);
            total += amplitude;
            amplitude *= 0.5;
        }
        return sum / total;
    }

    private latticeFor(periodU: number, periodV: number): Float32Array {
        const key = periodU * latticeKeyStride + periodV;
        let lattice = this.lattices.get(key);
        if (!lattice) {
            const random = new SeededRandom(hash(this.seed, `${periodU}x${periodV}`));
            lattice = Float32Array.from({ length: periodU * periodV }, () => random.next());
            this.lattices.set(key, lattice);
        }
        return lattice;
    }
}

/** Larger than any period, so two periods make one number to look a lattice up by. */
const latticeKeyStride = 1 << 16;

const wrap = (value: number, period: number) => ((value % period) + period) % period;
