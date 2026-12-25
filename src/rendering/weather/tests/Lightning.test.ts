import { weatherConfig } from '../../../design/weather';
import { Lightning, lightningConfig } from '../Lightning';
import type { StrikableCloud } from '../Thunderheads';

const { storm, thunderhead } = weatherConfig.states;
const cloud: StrikableCloud = { toward: [0, -1], meters: 14_000, base: 0.1, top: 0.7, halfWidth: 0.25 };

/** The bolts of `count` strikes one after the other, each as the shaders see it as it falls. */
const flashes = (count: number, clouds: readonly StrikableCloud[]) => {
    const lightning = new Lightning();
    return Array.from({ length: count }, (_, index) => {
        const { meters } = lightning.strike(index * 10, clouds.length ? thunderhead : storm, clouds);
        return { meters, ...lightning.flashAt(index * 10) };
    });
};

describe('lightning', () => {
    test('in a storm cloud it goes through the cloud, some of it down to the ground', () => {
        const struck = flashes(200, [cloud]);
        for (const { meters, toward, bolt } of struck) {
            expect(meters).toBe(cloud.meters);
            expect(toward).toEqual(cloud.toward);
            expect(bolt?.from[1]).toBeGreaterThan(cloud.base);
            expect(bolt?.from[1]).toBeLessThan(cloud.top);
        }
        const grounded = struck.filter(({ bolt }) => (bolt?.to[1] ?? 1) < 0).length / struck.length;
        expect(grounded).toBeGreaterThan(0.2);
        expect(grounded).toBeLessThan(0.7);
    });

    test('with no storm cloud it falls out of the low cloud to the ground, at the distances of the storm', () => {
        for (const { meters, bolt } of flashes(200, [])) {
            expect(meters).toBeGreaterThanOrEqual(storm.strikeMeters[0]);
            expect(meters).toBeLessThanOrEqual(storm.strikeMeters[1]);
            expect(bolt?.to[1]).toBeLessThan(0);
        }
    });

    test('some strikes show as a bolt and some only light the cloud', () => {
        const bolts = flashes(300, [cloud]).filter(({ bolt }) => bolt?.level === 1).length / 300;
        expect(Math.abs(bolts - lightningConfig.bolts)).toBeLessThan(0.15);
    });

    test('a flash is over within a few seconds', () => {
        const lightning = new Lightning();
        lightning.strike(0, thunderhead, [cloud]);
        expect(lightning.flashAt(0).brightness).toBeGreaterThan(1);
        expect(lightning.flashAt(4).brightness).toBeLessThan(0.001);
    });
});
