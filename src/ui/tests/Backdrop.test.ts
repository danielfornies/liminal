import { exposureOf } from '../Backdrop';

/** A picture's samples, each as bright as `light` says, from 0 to 1, of the point `[x, y]` it is taken at, from 0 to 1. */
const samplesOf = (light: (x: number, y: number) => number): number[] =>
    Array.from({ length: 32 * 18 }, (_, index) => {
        const value = 255 * light(((index % 32) + 0.5) / 32, (Math.floor(index / 32) + 0.5) / 18);
        return [value, value, value, 255];
    }).flat();

describe('the exposure of a picture behind words', () => {
    test('brightens a dark picture and dims a bright one', () => {
        expect(exposureOf(samplesOf(() => 0.12))).toBeGreaterThan(1.5);
        expect(exposureOf(samplesOf(() => 0.8))).toBeLessThan(0.5);
    });

    test('dims a picture with one light in the middle, though it is dark all round', () => {
        const sun = samplesOf((x, y) => (Math.hypot((x - 0.5) * 1.8, y - 0.5) < 0.3 ? 0.9 : 0.05));
        const aside = samplesOf((x, y) => (Math.hypot(x * 1.8, y - 0.5) < 0.3 ? 0.9 : 0.05));
        expect(exposureOf(sun)).toBeLessThan(0.7);
        expect(exposureOf(aside)).toBeGreaterThan(1);
    });

    test('never makes a black picture more than it can bear', () => {
        expect(exposureOf(samplesOf(() => 0))).toBeLessThanOrEqual(2.6);
    });
});
