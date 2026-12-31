import { murkIn, seaLight, seenWithin } from '../../materials/nodes/sea';
import { beamsUnder, gloomUnder, stirredBy, waterBetween, waterOff } from '../seaWaters';
import { shoreStyles } from '../shores';
import { weatherConfig } from '../weather';

describe('the water off a shore', () => {
    test('is each shore’s own by day, and alike off all of them in the deep', () => {
        const murks = shoreStyles.map((style) => waterOff([[style, 1]], 40).murk);
        expect(new Set(murks).size).toBeGreaterThan(shoreStyles.length / 2);
        const [first, ...others] = shoreStyles.map((style) => waterOff([[style, 1]], 130));
        for (const other of others) {
            expect(other.murk).toBeCloseTo(first.murk);
            for (const [index, swallowed] of other.swallows.entries())
                expect(swallowed).toBeCloseTo(first.swallows[index]);
        }
    });

    test('turns from one to the next without a step', () => {
        const [from, to] = [waterOff([['wood', 1]], 40), waterOff([['riviera', 1]], 40)];
        expect(waterBetween(from, to, 0).murk).toBeCloseTo(from.murk);
        expect(waterBetween(from, to, 1).motes.sinks).toBeCloseTo(to.motes.sinks);
        const shared = waterOff(
            [
                ['wood', 0.5],
                ['riviera', 0.5],
            ],
            40,
        );
        expect(waterBetween(from, to, 0.5).tint[0]).toBeCloseTo(shared.tint[0]);
    });

    test('never shows more of the bed than there is to be seen by the lip', () => {
        const furthest = seenWithin(seaLight.murk.out);
        for (const style of shoreStyles)
            for (let out = 0; out < 280; out += 10)
                expect(seenWithin(murkIn(out, waterOff([[style, 1]], out).murk))).toBeLessThanOrEqual(furthest + 1e-9);
    });
});

describe('the weather, from under the sea', () => {
    /** What the weather leaves of a fair day, where the sun gives four parts of it in ten. */
    const leftBy = ({ fill, sun }: { fill: number; sun: number }): number => fill * 0.6 + sun * 0.4;

    test('is darkest under a storm, and brightest under a clear sky', () => {
        const { clear, overcast, storm } = weatherConfig.states;
        const [fair, grey, dark] = [clear, overcast, storm].map((state) => gloomUnder(leftBy(state)));
        expect(fair).toBeGreaterThan(grey);
        expect(grey).toBeGreaterThan(dark);
        expect(dark).toBeGreaterThan(0);
    });

    test('lets the sun stand in the water only where it is out', () => {
        const share = ({ fill, sun }: { fill: number; sun: number }) => (sun * 0.4) / leftBy({ fill, sun });
        const { clear, rain, storm } = weatherConfig.states;
        expect(beamsUnder(share(clear))).toBeGreaterThan(1);
        expect(beamsUnder(share(rain))).toBeLessThan(0.3);
        expect(beamsUnder(share(storm))).toBeLessThan(0.05);
    });

    test('stirs up the silt of the shallows, and leaves the deep alone', () => {
        expect(stirredBy(1.6, 2)).toBeGreaterThan(1.4);
        expect(stirredBy(1.6, 60)).toBeCloseTo(1, 2);
        expect(stirredBy(0.8, 2)).toBe(1);
    });
});
