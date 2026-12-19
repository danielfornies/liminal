import { gustAt, gustAtPoint, gustGlsl, showerAt, windConfig, windDirectionAt, windSpeedAt } from '../wind';

const minutes = (count: number) => Array.from({ length: count * 600 }, (_, index) => index / 10);

describe('wind and showers', () => {
    test('the wind falls to lulls and rises to full gusts, never past either', () => {
        const gusts = minutes(10).map((seconds) => gustAt(seconds));
        expect(Math.min(...gusts)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...gusts)).toBeLessThanOrEqual(1);
        expect(gusts.filter((gust) => gust < 0.1).length).toBeGreaterThan(gusts.length * 0.05);
        expect(gusts.filter((gust) => gust > 0.9).length).toBeGreaterThan(gusts.length * 0.03);
    });

    test('gusts build and die away rather than jump', () => {
        const gusts = minutes(10).map((seconds) => gustAt(seconds));
        const steepest = Math.max(...gusts.slice(1).map((gust, index) => Math.abs(gust - gusts[index])));
        expect(steepest).toBeLessThan(0.08);
    });

    test('a gust front sweeps downwind, reaching each point in turn', () => {
        const seconds = 100;
        const [dx, dz] = windDirectionAt(seconds);
        expect(Math.hypot(dx, dz)).toBeCloseTo(1, 6);
        expect(gustAtPoint(seconds, [0, 0])).toBeCloseTo(gustAt(seconds), 6);
        const downwind: [number, number] = [dx * windConfig.gustSpeed * 2, dz * windConfig.gustSpeed * 2];
        // The direction veers a little in two seconds, so the match is close, not exact.
        expect(gustAtPoint(seconds + 2, downwind)).toBeCloseTo(gustAt(seconds), 2);
    });

    test('a gusty weather swings the wind wider between lulls and gusts than a still one', () => {
        const spread = (gustiness: number) => {
            const gusts = minutes(10).map((seconds) => gustAt(seconds, gustiness));
            return gusts.filter((gust) => gust < 0.1 || gust > 0.9).length;
        };
        expect(spread(1.6)).toBeGreaterThan(spread(1));
        expect(spread(1)).toBeGreaterThan(spread(0.5));
    });

    test('a spell of weather turns the wind off its usual heading', () => {
        const [x, z] = windDirectionAt(100);
        const [vx, vz] = windDirectionAt(100, 0.5);
        expect(Math.acos(x * vx + z * vz)).toBeCloseTo(0.5, 6);
    });

    test('the wind blows between a calm and a gale of its own', () => {
        const speeds = minutes(10).map((seconds) => windSpeedAt(seconds));
        expect(Math.min(...speeds)).toBeGreaterThanOrEqual(windConfig.calm - 1e-9);
        expect(Math.max(...speeds)).toBeLessThanOrEqual(windConfig.gusting + 1e-9);
    });

    test('rain comes and goes between a drizzle and a downpour over minutes', () => {
        const showers = minutes(30).map((seconds) => showerAt(seconds));
        expect(Math.min(...showers)).toBeGreaterThanOrEqual(0.3 - 1e-9);
        expect(Math.max(...showers)).toBeLessThanOrEqual(1);
        expect(Math.max(...showers) - Math.min(...showers)).toBeGreaterThan(0.4);
        const steepest = Math.max(...showers.slice(1).map((shower, index) => Math.abs(shower - showers[index])));
        expect(steepest).toBeLessThan(0.005);
    });

    test('the shaders gust from the same waves as the sound', () => {
        expect(gustGlsl).toContain('float windGust(float t)');
        expect(gustGlsl).toContain('0.32 * sin(0.093 * t + 0.7)');
        expect(gustGlsl).toContain(`/ ${windConfig.gustSpeed.toFixed(1)}`);
        expect(gustGlsl).not.toMatch(/[^.\d]\d+ \*/);
    });
});
