import { describe, expect, test } from 'vitest';
import { WaveSwimmer, waveSwimmerConfig } from '../sea/WaveSwimmer';

describe('what swims in the great wave', () => {
    test('comes out of its depth, crosses, and goes back, never appearing or vanishing at a stroke', () => {
        const swimmer = new WaveSwimmer();
        const { speed, reach, waits } = waveSwimmerConfig;
        const crossing = (2 * reach) / speed;
        const shown: number[] = [];
        for (let at = 0; at < (crossing + waits[1]) * 2; at += 0.1) {
            swimmer.update(0.1, 0);
            shown.push(swimmer.shows);
        }
        expect(Math.max(...shown)).toBe(1);
        expect(shown.filter((share) => share === 0).length * 0.1).toBeGreaterThan(waits[0]);
        for (let index = 1; index < shown.length; index++)
            expect(Math.abs(shown[index] - shown[index - 1])).toBeLessThan(0.02);
    });
});
