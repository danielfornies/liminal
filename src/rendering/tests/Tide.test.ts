import { describe, expect, test } from 'vitest';
import { bedDepth } from '../../design/coastLand';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { Tide, tideConfig } from '../sea/Tide';

const frame = 0.1;

const run = (tide: Tide, seconds: number, isDue: boolean): void => {
    for (let at = 0; at < seconds; at += frame) tide.update(frame, isDue);
};

describe('the tide before the great wave', () => {
    test('draws out only off its shore, never faster than it ebbs, and stays out', () => {
        const tide = new Tide(createSharedUniforms());
        run(tide, 60, false);
        expect(tide.low).toBe(0);
        run(tide, tideConfig.after - 1, true);
        expect(tide.low).toBe(0);
        run(tide, 11, true);
        expect(tide.low).toBeGreaterThan(0);
        expect(tide.low).toBeLessThanOrEqual(tideConfig.ebbs * 10.2);
        run(tide, 200, true);
        expect(tide.low).toBeGreaterThan(tideConfig.lowest * 0.95);
        expect(tide.low).toBeLessThanOrEqual(tideConfig.lowest);
        expect(tide.out).toBeGreaterThan(20);
        expect(bedDepth(tide.out, 'shelf')).toBeCloseTo(tide.low, 0);
    });

    test('comes back once the shore is left', () => {
        const tide = new Tide(createSharedUniforms());
        run(tide, 200, true);
        run(tide, tideConfig.lowest / tideConfig.floods + 1, false);
        expect(tide.low).toBe(0);
        expect(tide.out).toBe(0);
    });
});
