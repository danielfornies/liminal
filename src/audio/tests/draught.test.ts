import { describe, expect, test } from 'vitest';
import { draughtAt } from '../draught';

const minutes = Array.from({ length: 40 * 60 }, (_, second) => draughtAt(second));

describe('a draught under a roof', () => {
    test('comes and goes, and more often than not there is none', () => {
        const still = minutes.filter((level) => level < 0.05).length / minutes.length;
        expect(still).toBeGreaterThan(0.5);
        expect(Math.max(...minutes)).toBeGreaterThan(0.8);
    });

    test('never blows for as long as a minute without letting up', () => {
        let [blowing, longest] = [0, 0];
        for (const level of minutes) {
            blowing = level > 0.05 ? blowing + 1 : 0;
            longest = Math.max(longest, blowing);
        }
        expect(longest).toBeLessThan(60);
    });

    test('takes seconds to rise and to fall', () => {
        for (let second = 1; second < minutes.length; second++)
            expect(Math.abs(minutes[second] - minutes[second - 1])).toBeLessThan(1 / 3);
    });
});
