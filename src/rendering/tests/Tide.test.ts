import { describe, expect, test } from 'vitest';
import { bedDepth } from '../../design/coastLand';
import { greatWaveConfig } from '../../design/greatWave';
import { createSharedUniforms } from '../../materials/sharedUniforms';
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

    test('comes back once the shore is left', () => {
        const tide = new Tide(createSharedUniforms());
        run(tide, 200, lowest);
        run(tide, lowest / tideConfig.floods + 1);
        expect(tide.low).toBe(0);
        expect(tide.out).toBe(0);
    });
});
