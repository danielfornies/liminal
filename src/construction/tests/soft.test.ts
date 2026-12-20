import { describe, expect, test } from 'vitest';
import { drawCushion, drawDrape } from '../elements/soft';
import { MeshBatcher } from '../MeshBatcher';

/** Every point drawn, as `[x, y, z]`. */
const pointsOf = (batcher: MeshBatcher): number[][] =>
    batcher
        .entries()
        .flatMap(({ positions }) =>
            Array.from({ length: positions.length / 3 }, (_, i) => [...positions.slice(i * 3, i * 3 + 3)]),
        );

describe('soft furnishings', () => {
    test('a cushion stays within the box it stands for, and fills it', () => {
        const batcher = new MeshBatcher([0, 0]);
        drawCushion(batcher, 'fabric', [1, 0.5, 2], [0.4, 0.4, 0.12]);
        const points = pointsOf(batcher);
        const [low, high] = [0, 1, 2]
            .map((axis) => [
                Math.min(...points.map((point) => point[axis])),
                Math.max(...points.map((point) => point[axis])),
            ])
            .reduce<[number[], number[]]>(
                (bounds, [min, max]) => [
                    [...bounds[0], min],
                    [...bounds[1], max],
                ],
                [[], []],
            );
        expect(low.map((value, axis) => value - [0.8, 0.3, 1.94][axis]).every((gap) => gap > -1e-6 && gap < 0.01)).toBe(
            true,
        );
        expect(
            high.map((value, axis) => [1.2, 0.7, 2.06][axis] - value).every((gap) => gap > -1e-6 && gap < 0.01),
        ).toBe(true);
    });

    test('a drape hangs as far as it is told, only down the sides it is given', () => {
        const batcher = new MeshBatcher([0, 0]);
        const top = { x0: 0, z0: 0, x1: 1, z1: 2 };
        drawDrape(batcher, 'linen', { top, height: 0.5, hang: { e: 0.3, s: 0.3 }, shoulder: 0.04, folds: 0.03 });
        const points = pointsOf(batcher);
        // Along the middle of a side it falls the length it was given, less what rounds the edge; past a corner it
        // falls in a cone, and so further.
        const side = points.filter(([x, , z]) => x > top.x1 && z > 0.5 && z < 1.5);
        const sideLowest = Math.min(...side.map(([, y]) => y));
        expect(sideLowest).toBeGreaterThan(0.5 - 0.3 - 0.01);
        expect(sideLowest).toBeLessThan(0.5 - 0.25);
        expect(Math.min(...points.map(([, y]) => y))).toBeGreaterThan(0.5 - Math.hypot(0.3, 0.3) - 0.01);
        expect(Math.min(...points.map(([x]) => x))).toBeGreaterThanOrEqual(top.x0 - 1e-6);
        expect(Math.min(...points.map(([, , z]) => z))).toBeGreaterThanOrEqual(top.z0 - 1e-6);
        expect(points.every((point) => point.every(Number.isFinite))).toBe(true);
    });
});
