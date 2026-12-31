import { createSharedUniforms } from '../../materials/sharedUniforms';
import { Tide, tideConfig } from '../sea/Tide';

const step = 0.05;

/** A tide drawn out before the great wave for so many seconds. */
const drawnOut = (seconds: number, lowest: number): Tide => {
    const tide = new Tide(createSharedUniforms());
    for (let t = 0; t < seconds; t += step) tide.update(step, lowest);
    return tide;
};

test('it draws out while the wave hangs, and its edge with it', () => {
    const tide = drawnOut(60, 5);
    expect(tide.low).toBeGreaterThan(2);
    expect(tide.low).toBeLessThanOrEqual(5);
    expect(tide.out).toBeGreaterThan(0);
});

test('before the wave it comes back from where it was, over its level and up the beach, and never by a leap', () => {
    const tide = drawnOut(60, 5);
    let before = tide.low;
    for (let come = 0.01; come <= 1; come += 0.01) {
        tide.update(step, 5, { come, height: 2 });
        expect(tide.low).toBeLessThan(before);
        expect(before - tide.low).toBeLessThan(0.1);
        before = tide.low;
    }
    tide.update(step, 5, { come: 1, height: 2 });
    expect(tide.low).toBeCloseTo(-2);
    expect(tide.out).toBeCloseTo(-2 * tideConfig.inland);
});

test('once the wave has gone over, it sinks back to its level', () => {
    const tide = drawnOut(20, 5);
    tide.update(step, 5, { come: 1, height: 2 });
    for (let t = 0; t < 2 / tideConfig.floods + 1; t += step) tide.update(step, undefined);
    expect(tide.low).toBe(0);
});
