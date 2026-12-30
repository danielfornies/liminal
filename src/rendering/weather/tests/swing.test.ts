import { describe, expect, test } from 'vitest';
import type { Vec2, Vec3 } from '../../../types/geometry';
import type { Hang } from '../../../types/lights';
import { type SwingWeather, swingConfig, swingTilt, swungPoint } from '../swing';
import { windDirectionAt, windNowAt } from '../wind';

const weatherAt = (seconds: number): SwingWeather => ({
    seconds,
    wind: windNowAt(seconds),
    gustiness: 1,
    strength: 1,
});

/** A tenth of a second apart, for `count` minutes. */
const minutes = (count: number) => Array.from({ length: count * 600 }, (_, index) => index / 10);

const lengthOf = ([x, z]: Vec2) => Math.hypot(x, z);

const hook: Hang = { pivot: [3, 4, 5], length: 0.8 };

describe('lamps swinging on their cables', () => {
    test('a lamp swings whole about its hook, towards its tilt', () => {
        const bulb: Vec3 = [3, 4 - 0.8, 5];
        const [x, y, z] = swungPoint(bulb, hook.pivot, [0.1, 0]);
        expect(x).toBeCloseTo(3 + 0.8 * Math.sin(0.1), 6);
        expect(y).toBeCloseTo(4 - 0.8 * Math.cos(0.1), 6);
        expect(z).toBeCloseTo(5, 6);
        const toward = swungPoint(bulb, hook.pivot, [0, 0.1]);
        expect(toward[2]).toBeGreaterThan(5);
        const tilted = swungPoint(bulb, hook.pivot, [0.2, -0.3]);
        expect(Math.hypot(tilted[0] - 3, tilted[1] - 4, tilted[2] - 5)).toBeCloseTo(0.8, 6);
    });

    test('in still air a lamp only stirs, by the draught', () => {
        const tilts = minutes(2).map((seconds) => lengthOf(swingTilt(hook, weatherAt(seconds), 0)));
        expect(Math.max(...tilts)).toBeLessThanOrEqual(swingConfig.draught * Math.SQRT2 + 1e-9);
        expect(Math.max(...tilts)).toBeGreaterThan(swingConfig.draught * 0.5);
    });

    test('the wind leans a lamp downwind, the more of it that reaches the lamp', () => {
        const leanAt = (exposure: number) =>
            minutes(4).reduce((sum, seconds) => {
                const [tx, tz] = swingTilt(hook, weatherAt(seconds), exposure);
                const [wx, wz] = windDirectionAt(seconds);
                return sum + tx * wx + tz * wz;
            }, 0) /
            (4 * 600);
        expect(leanAt(1)).toBeGreaterThan(leanAt(0.3));
        expect(leanAt(0.3)).toBeGreaterThan(Math.abs(leanAt(0)) + 0.005);
    });

    test('no wind leans a lamp further than the steepest it may', () => {
        const storm = (seconds: number): SwingWeather => ({
            seconds,
            wind: windNowAt(seconds),
            gustiness: 2,
            strength: 3,
        });
        const tilts = minutes(4).map((seconds) => lengthOf(swingTilt(hook, storm(seconds), 1)));
        const { steepest, buffet, draught } = swingConfig;
        expect(Math.max(...tilts)).toBeLessThan(steepest * (1 + buffet) + draught * 2);
    });

    test('a lamp on a long cable swings more slowly, and no wider than one on the longest that swings freely', () => {
        const short: Hang = { pivot: [0, 10, 0], length: 1 };
        const longest: Hang = { pivot: [0, 10, 0], length: swingConfig.longest };
        const long: Hang = { pivot: [0, 10, 0], length: 9 };
        const reach = (hang: Hang) =>
            Math.max(...minutes(4).map((seconds) => hang.length * lengthOf(swingTilt(hang, weatherAt(seconds), 1))));
        expect(reach(long)).toBeLessThan(reach(longest) * 1.15);
        expect(reach(long)).toBeGreaterThan(reach(short));
        const turns = (hang: Hang) => {
            const along = minutes(1).map((seconds) => swingTilt(hang, weatherAt(seconds), 0)[0]);
            return along.slice(1).filter((value, index) => Math.sign(value) !== Math.sign(along[index])).length;
        };
        expect(turns(long)).toBeLessThan(turns(short) / 2);
    });
});
