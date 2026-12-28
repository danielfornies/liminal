import { describe, expect, test } from 'vitest';
import { SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import { type RockGrain, roughen } from '../elements/rockRelief';

const grains: RockGrain[] = ['broken', 'molten'];

const somewhere = (random: SeededRandom): Vec3 => [
    random.range(-400, 400),
    random.range(-40, 40),
    random.range(-400, 400),
];

describe('the relief of rock', () => {
    test('is the same along a seam whatever the rock either side of it, and only ever closes in', () => {
        const random = new SeededRandom(3);
        for (let point = 0; point < 2000; point++) {
            const [world, y] = [somewhere(random), random.range(0, 6)];
            const [broken, molten] = grains.map((grain, index) =>
                roughen(0, world, y, 0, { grain, rugged: 1 + index }),
            );
            expect(broken).toBe(molten);
            expect(broken).toBeGreaterThanOrEqual(0);
        }
    });

    test.each(grains)('leaves the ways through %s rock about as wide as they were laid', (grain) => {
        const random = new SeededRandom(5);
        for (let point = 0; point < 4000; point++) {
            const closed = roughen(0, somewhere(random), random.range(0.2, 1.8), 1, { grain, rugged: 2 });
            expect(closed).toBeLessThan(0.45);
        }
    });

    test.each(grains)('hangs %s rock out over heads by half a metre and more here and there', (grain) => {
        const random = new SeededRandom(7);
        const out = Array.from({ length: 4000 }, () => roughen(0, somewhere(random), 5, 1, { grain, rugged: 1 }));
        expect(Math.max(...out)).toBeGreaterThan(0.6);
        expect(Math.min(...out)).toBeLessThan(-0.4);
    });
});
