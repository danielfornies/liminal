import { describe, expect, it } from 'vitest';
import { sunBreakAt } from '../sunBreaks';

const clear = { sun: 1, rain: 0 };
const minutes = Array.from({ length: 3600 }, (_, second) => second);

describe('sun breaks', () => {
    it('come and go, and stay away most of the time', () => {
        const breaks = minutes.map((second) => sunBreakAt(second, clear));
        const out = breaks.filter((level) => level > 0.1).length / breaks.length;
        expect(out).toBeGreaterThan(0.08);
        expect(out).toBeLessThan(0.4);
        expect(Math.max(...breaks)).toBeGreaterThan(0.8);
    });

    it('swell and fade slowly', () => {
        for (const second of minutes)
            expect(Math.abs(sunBreakAt(second + 1, clear) - sunBreakAt(second, clear))).toBeLessThan(0.25);
    });

    it('never come under rain or thick cloud', () => {
        for (const second of minutes) {
            expect(sunBreakAt(second, { sun: 1, rain: 0.5 })).toBe(0);
            expect(sunBreakAt(second, { sun: 0.2, rain: 0 })).toBe(0);
        }
    });
});
