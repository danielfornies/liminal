import { describe, expect, it } from 'vitest';
import { drivenGear, type Gear, gearRadius } from '../props/machineProps';

describe('gears that mesh', () => {
    const pitch = 0.3;
    const driver: Gear = { center: [1, 2], teeth: 36, rate: 0.1, set: 0.13 };

    it.each([
        [12, 0.4],
        [23, 2.9],
        [40, 5.1],
    ])('a gear of %i teeth at %f turns against its driver, a tooth to each gap', (teeth, angle) => {
        const gear = drivenGear(driver, teeth, angle, pitch);
        const apart = Math.hypot(gear.center[0] - driver.center[0], gear.center[1] - driver.center[1]);
        expect(apart).toBeCloseTo(gearRadius(driver.teeth, pitch) + gearRadius(teeth, pitch));
        expect(gear.rate * teeth).toBeCloseTo(-driver.rate * driver.teeth);

        // Where they touch, one's tooth stands half a pitch from the other's.
        const past = (towards: number, { set, teeth: count }: Gear) => ((towards - set) * count) / (Math.PI * 2);
        const together = past(angle, driver) + past(angle + Math.PI, gear);
        expect(Math.abs(together - Math.round(together))).toBeCloseTo(0.5);
    });
});
