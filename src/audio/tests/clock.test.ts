import { describe, expect, it } from 'vitest';
import { zones } from '../../design/zones';
import { clockTicks } from '../soundBeds';

describe('the alarm clock', () => {
    const rate = 8000;
    const ticks = clockTicks(rate);
    const loudest = (from: number, to: number) =>
        Math.max(...Array.from(ticks.subarray(Math.round(from * rate), Math.round(to * rate)), Math.abs));

    it('ticks once a second, a tick then a softer tock, silent between', () => {
        expect(ticks.length).toBe(2 * rate);
        expect(ticks.every(Number.isFinite)).toBe(true);
        const [tick, tock] = [loudest(0, 0.05), loudest(1, 1.05)];
        expect(tick).toBeGreaterThan(0.3);
        expect(tick).toBeLessThanOrEqual(1);
        expect(tock).toBeGreaterThan(0.3);
        expect(tock).toBeLessThan(tick);
        expect(loudest(0.05, 1)).toBe(0);
        expect(loudest(1.05, 2)).toBe(0);
    });

    it('is heard only in the real bedroom', () => {
        const ticking = Object.entries(zones)
            .filter(([, zone]) => (zone.soundscape.beds.clock ?? 0) > 0)
            .map(([id]) => id);
        expect(ticking).toEqual(['realBedroom']);
    });
});
