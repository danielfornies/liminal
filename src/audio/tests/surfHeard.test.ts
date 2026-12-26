import { describe, expect, test } from 'vitest';
import { surfHeard } from '../surfHeard';

const inland = Array.from({ length: 140 }, (_, meters) => meters);

describe('the surf from inland', () => {
    test('is whole on the beach, faint beside a bay and gone between one bay and the next', () => {
        expect(surfHeard(0, false)).toEqual({ level: 1, hertz: 16000, afar: 0 });
        expect(surfHeard(45, false).level).toBeGreaterThan(0.15);
        expect(surfHeard(100, false).level).toBe(0);
    });

    test('comes from where the sea lies once out of sight of it', () => {
        expect(surfHeard(45, false).afar).toBe(1);
    });

    test('only grows louder and clearer on the way to the water', () => {
        for (const indoors of [false, true])
            for (const meters of inland.slice(1)) {
                const [nearer, further] = [surfHeard(meters - 1, indoors), surfHeard(meters, indoors)];
                expect(nearer.level).toBeGreaterThanOrEqual(further.level);
                expect(nearer.hertz).toBeGreaterThanOrEqual(further.hertz);
            }
    });

    test('comes through walls as a dull weight', () => {
        for (const meters of inland) {
            const [open, walled] = [surfHeard(meters, false), surfHeard(meters, true)];
            expect(walled.level).toBeLessThanOrEqual(open.level);
            expect(walled.hertz).toBeLessThan(500);
        }
    });
});
