import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/geometry';
import { crowPace, crowsOver, flightConfig } from '../CrowFlight';

describe('crows over the dead', () => {
    it('hang still once the player stands under them, and fly the faster the further off they are', () => {
        expect(crowPace(0)).toBe(0);
        expect(crowPace(flightConfig.still)).toBe(0);
        expect(crowPace(30)).toBeGreaterThan(0);
        expect(crowPace(30)).toBeLessThan(crowPace(60));
        expect(crowPace(200)).toBeCloseTo(flightConfig.pace);
    });

    it('wheel over the nearest thing in reach, and keep to it until another is well nearer', () => {
        const [near, far]: Vec3[] = [
            [20, 0, 0],
            [0, 0, 26],
        ];
        expect(crowsOver([far, near], [0, 0], undefined)).toBe(near);
        expect(crowsOver([far, near], [0, 0], far)).toBe(far);
        expect(crowsOver([far, near], [15, 0], far)).toBe(near);
        expect(crowsOver([[500, 0, 0]], [0, 0], undefined)).toBeUndefined();
    });
});
