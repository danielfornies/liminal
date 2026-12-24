import { describe, expect, it } from 'vitest';
import { machineRound } from '../soundBeds';

describe('the machines of the works', () => {
    const rate = 8000;
    const round = machineRound(rate);

    it('go round without a click where the loop meets itself', () => {
        const steps = Array.from(round.subarray(1), (sample, index) => Math.abs(sample - round[index]));
        const seam = Math.abs(round[0] - round[round.length - 1]);
        expect(seam).toBeLessThanOrEqual(Math.max(...steps));
    });

    it('are loud, but never past what the speakers take', () => {
        expect(round.every(Number.isFinite)).toBe(true);
        const loudest = round.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
        expect(loudest).toBeGreaterThan(0.3);
        expect(loudest).toBeLessThanOrEqual(1);
    });
});
