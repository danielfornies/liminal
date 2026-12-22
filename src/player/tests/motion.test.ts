import { describe, expect, test } from 'vitest';
import type { Vec2 } from '../../types/geometry';
import { curveThrough, wander } from '../motion';

const keys: Vec2[] = [
    [0, 0],
    [1, 0.9],
    [1.5, 1],
    [2, 0.4],
    [3, 0.4],
];

describe('curveThrough', () => {
    test('passes through every key and holds beyond the ends', () => {
        for (const [at, value] of keys) expect(curveThrough(keys, at)).toBeCloseTo(value);
        expect(curveThrough(keys, -1)).toBe(0);
        expect(curveThrough(keys, 9)).toBe(0.4);
    });

    test('never swings past a key, and holds still between two equal ones', () => {
        for (let at = 0; at <= 3; at += 0.01) {
            const value = curveThrough(keys, at);
            expect(value).toBeGreaterThanOrEqual(-1e-9);
            expect(value).toBeLessThanOrEqual(1 + 1e-9);
            if (at > 2) expect(value).toBeCloseTo(0.4);
        }
    });

    test('flows through a key on the way rather than stopping there', () => {
        const before = curveThrough(keys, 0.99);
        const after = curveThrough(keys, 1.01);
        expect(after - before).toBeGreaterThan(0.001);
    });
});

describe('wander', () => {
    test('stays within about -1 and 1, and each strand wanders its own way', () => {
        for (let seconds = 0; seconds < 60; seconds += 0.37) {
            expect(Math.abs(wander(seconds, 1))).toBeLessThanOrEqual(1);
        }
        expect(wander(5, 1)).not.toBeCloseTo(wander(5, 2));
    });
});
