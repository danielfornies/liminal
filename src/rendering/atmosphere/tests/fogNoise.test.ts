import type { Vec2 } from '../../../types/geometry';
import { fogPeriods, fogWallAt } from '../fogNoise';

const points = Array.from({ length: 900 }, (_, index): Vec2 => [(index % 30) * 61.3, Math.floor(index / 30) * 58.7]);

describe('walls of fog', () => {
    test('there is clear air between them, and thick fog in them', () => {
        const walls = points.map((point) => fogWallAt(point, [0, 0]));
        const share = (isSo: (wall: number) => boolean) => walls.filter(isSo).length / walls.length;
        expect(share((wall) => wall < 0.2)).toBeGreaterThan(0.15);
        expect(share((wall) => wall > 0.8)).toBeGreaterThan(0.15);
        for (const wall of walls) {
            expect(wall).toBeGreaterThanOrEqual(0);
            expect(wall).toBeLessThanOrEqual(1);
        }
    });

    test('they are carried along with the air, and repeat without a seam', () => {
        for (const [x, z] of points.slice(0, 60)) {
            const wall = fogWallAt([x, z], [0, 0]);
            expect(fogWallAt([x + 40, z - 25], [40, -25])).toBeCloseTo(wall, 5);
            expect(fogWallAt([x, z], [fogPeriods.walls, 0])).toBeCloseTo(wall, 5);
        }
    });

    test('they close in over tens of metres, never at a step', () => {
        for (const [x, z] of points.slice(0, 200))
            expect(Math.abs(fogWallAt([x + 1, z], [0, 0]) - fogWallAt([x, z], [0, 0]))).toBeLessThan(0.12);
    });
});
