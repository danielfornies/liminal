import { describe, expect, test } from 'vitest';
import { bedDepth } from '../../design/coastLand';
import { greatWaveConfig } from '../../design/greatWave';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { seaHeight, seaMotion } from '../sea/swell';
import { Tide, tideConfig } from '../sea/Tide';

const frame = 0.1;
const [, lowest] = greatWaveConfig.ebbs;

const run = (tide: Tide, seconds: number, lowest?: number): void => {
    for (let at = 0; at < seconds; at += frame) tide.update(frame, lowest);
};

describe('the tide before the great wave', () => {
    test('draws out only by a shore, never faster than it ebbs, and stays out', () => {
        const tide = new Tide(createSharedUniforms());
        run(tide, 60);
        expect(tide.low).toBe(0);
        run(tide, tideConfig.after - 1, lowest);
        expect(tide.low).toBe(0);
        run(tide, 11, lowest);
        expect(tide.low).toBeGreaterThan(0);
        expect(tide.low).toBeLessThanOrEqual(tideConfig.ebbs * 10.2);
        run(tide, 200, lowest);
        expect(tide.low).toBeGreaterThan(lowest * 0.95);
        expect(tide.low).toBeLessThanOrEqual(lowest);
        expect(tide.out).toBeGreaterThan(20);
        for (const profile of ['shelf', 'deep'] as const)
            expect(Math.abs(bedDepth(tide.out, profile) - tide.low)).toBeLessThan(0.1);
    });

    test('draws its edge out without a jump', () => {
        const tide = new Tide(createSharedUniforms());
        run(tide, tideConfig.after, lowest);
        for (let at = 0; at < 200; at += frame) {
            const before = tide.out;
            tide.update(frame, lowest);
            expect(tide.out).toBeGreaterThanOrEqual(before);
            expect(tide.out - before).toBeLessThan(0.2);
        }
    });

    test('leaves the breakers where they are as it draws out', () => {
        const { length, peak } = seaMotion.breakers;
        /** Where the first breaker out past their highest has its crest, in metres from the waterline at rest. */
        const crestBy = (drawnOut: number): number => {
            const height = (atRest: number) => seaHeight([0, 0], { depth: 3, out: atRest - drawnOut, atRest }, 2, 0);
            const from = peak + drawnOut;
            const outs = Array.from({ length: 140 }, (_, index) => peak + 0.25 + (index / 140) * length);
            return outs.filter((out) => out > from).reduce((best, out) => (height(out) > height(best) ? out : best));
        };
        expect(crestBy(0.25)).toBeCloseTo(crestBy(0), 5);
    });

    test('comes back once the shore is left', () => {
        const tide = new Tide(createSharedUniforms());
        run(tide, 200, lowest);
        run(tide, lowest / tideConfig.floods + 1);
        expect(tide.low).toBe(0);
        expect(tide.out).toBe(0);
    });
});
