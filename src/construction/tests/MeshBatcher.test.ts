import { flameCard } from '../../shared/flameCard';
import { MeshBatcher } from '../MeshBatcher';

/** Fraction of triangles whose winding faces the same way as their stored normal. */
const outwardFraction = (batcher: MeshBatcher): number => {
    let agreeing = 0;
    let total = 0;
    for (const { positions, normals } of batcher.entries()) {
        for (let t = 0; t < positions.length; t += 9) {
            const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.slice(t, t + 9);
            const e1 = [bx - ax, by - ay, bz - az];
            const e2 = [cx - ax, cy - ay, cz - az];
            const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            const area = Math.hypot(...cross);
            if (area < 1e-9) continue;

            const n = [normals[t], normals[t + 1], normals[t + 2]];
            total++;
            if (cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] > 0) agreeing++;
        }
    }
    return agreeing / total;
};

describe('MeshBatcher shapes', () => {
    const cases: [string, (batcher: MeshBatcher) => void][] = [
        ['box', (b) => b.box('concrete', [0, 0, 0], [1, 2, 3])],
        ['roundedBox', (b) => b.roundedBox('concrete', [0, 0, 0], [1, 2, 3], 0.1)],
        ['orientedBox', (b) => b.orientedBox('concrete', [1, 1, 1], [1, 0.5, 2], [0.3, 0.7, -0.2], 0.05)],
        [
            'lathe',
            (b) =>
                b.lathe(
                    'concrete',
                    [0, 0, 0],
                    [
                        [0, 0],
                        [0.3, 0],
                        [0.2, 0.5],
                        [0.35, 1],
                        [0, 1.1],
                    ],
                ),
        ],
        ['torus', (b) => b.torus('chrome', [0, 1, 0], 0.5, 0.05, { axis: 'x' })],
        [
            'extrudeSide',
            (b) =>
                b.extrudeSide(
                    'concrete',
                    [
                        [-1, 0],
                        [1, 0],
                        [1, 0.5],
                        [0.2, 1],
                        [-1, 0.6],
                    ],
                    [-0.5, 0.5],
                    0.04,
                ),
        ],
        ['cylinder', (b) => b.cylinder('concrete', [0, 0], 0.3, [0, 1])],
        ['sphere', (b) => b.sphere('concrete', [0, 1, 0], 0.4)],
        ['roundedPillar', (b) => b.roundedPillar('concrete', { x0: 0, z0: 0, x1: 0.6, z1: 0.4 }, [0, 2], 0.1)],
    ];

    test.each(cases)('%s faces outwards, also inside a turned frame', (_, draw) => {
        const plain = new MeshBatcher([0, 0]);
        draw(plain);
        expect(outwardFraction(plain)).toBeGreaterThan(0.99);
        const framed = new MeshBatcher([0, 0]);
        framed.withFrame({ position: [3, 4], turns: 3 }, () => draw(framed));
        expect(outwardFraction(framed)).toBeGreaterThan(0.99);
    });

    test("a prop's boxes have their edges eased within their own bounds, facing outwards", () => {
        const batcher = new MeshBatcher([0, 0], 1, 0.02);
        batcher.withFrame({ position: [3, 4], turns: 1 }, () =>
            batcher.box('concrete', [-0.4, 0, -0.3], [0.4, 0.7, 0.3]),
        );
        const [entry] = batcher.entries();
        expect(entry.positions.length / 9).toBe(44);
        expect(outwardFraction(batcher)).toBeGreaterThan(0.99);
        const along = (axis: number) => [...entry.positions].filter((_, index) => index % 3 === axis);
        expect([Math.min(...along(0)), Math.max(...along(0))]).toEqual([
            expect.closeTo(2.7, 5),
            expect.closeTo(3.3, 5),
        ]);
        expect([Math.min(...along(1)), Math.max(...along(1))]).toEqual([expect.closeTo(0, 5), expect.closeTo(0.7, 5)]);
    });

    test('boxes outside a frame, with a face hidden, or too thin keep their sharp edges', () => {
        const batcher = new MeshBatcher([0, 0], 1, 0.02);
        batcher.box('concrete', [0, 0, 0], [1, 1, 1]);
        batcher.withFrame({ position: [3, 4], turns: 0 }, () => {
            batcher.box('concrete', [0, 0, 0], [1, 1, 1], ['bottom']);
            batcher.box('concrete', [0, 0, 0], [1, 0.01, 1]);
            batcher.box('concrete', [0, 0, 0], [0.035, 0.45, 0.035]);
        });
        expect(batcher.triangleCount).toBe(12 + 10 + 12 + 12);
    });

    test('extrudeSide spans exactly its x range', () => {
        const batcher = new MeshBatcher([0, 0]);
        batcher.extrudeSide(
            'concrete',
            [
                [-1, 0],
                [1, 0],
                [1, 1],
                [-1, 1],
            ],
            [0.2, 1.4],
            0.05,
        );
        const xs = batcher.entries().flatMap(({ positions }) => [...positions].filter((_, index) => index % 3 === 0));
        expect(Math.min(...xs)).toBeCloseTo(0.2, 5);
        expect(Math.max(...xs)).toBeCloseTo(1.4, 5);
    });

    test('a hanging lamp is batched apart, each vertex carrying its hook and its cable', () => {
        const batcher = new MeshBatcher([16, 32]);
        batcher.sphere('concrete', [1, 1, 1], 0.2);
        let hook: number[] = [];
        batcher.withFrame({ position: [4, 4], turns: 1 }, () => {
            hook = batcher.toChunk([1, 3, 0]);
            batcher.hanging({ pivot: [1, 3, 0], length: 2 }, () => batcher.sphere('concrete', [1, 1, 0], 0.2));
        });
        const entries = batcher.entries();
        expect(entries).toHaveLength(2);
        const still = entries.find((entry) => !entry.hangs);
        const hanging = entries.find((entry) => entry.hangs);
        expect(still?.slot.material).toBe('concrete');
        expect(hanging?.slot.material).toBe('concrete');
        const hangs = [...(hanging?.hangs ?? [])];
        expect(hangs.length).toBe(((hanging?.positions.length ?? 0) / 3) * 4);
        for (let index = 0; index < hangs.length; index += 4) {
            expect(hangs.slice(index, index + 3).map((value, axis) => value - hook[axis])).toEqual([0, 0, 0]);
            expect(hangs[index + 3]).toBe(2);
        }
    });

    test('lower detail means fewer triangles', () => {
        const count = (detail: number) => {
            const batcher = new MeshBatcher([0, 0], detail);
            batcher.cylinder('concrete', [0, 0], 0.3, [0, 1]);
            batcher.sphere('concrete', [0, 1, 0], 0.4);
            return batcher.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);
        };
        expect(count(0.5)).toBeLessThan(count(1));
    });
});

describe('MeshBatcher flames', () => {
    test('every corner of a flame leads back to its foot, whichever way its prop is turned and scaled', () => {
        const batcher = new MeshBatcher([0, 0]);
        batcher.withFrame({ position: [3, 5], turns: 1, pose: { yaw: 0.4, scale: 2 } }, () =>
            batcher.flame('fireFlame', [0, 1, 0], 0.5, 20),
        );
        const [{ positions, normals, uvs }] = batcher.entries();
        for (let corner = 0; corner < positions.length / 3; corner++) {
            const [across, up] = uvs.slice(corner * 2, corner * 2 + 2);
            const height = Math.abs(across) / flameCard.halfWidth;
            expect(height).toBeCloseTo(1);
            const foot = [0, 1, 2].map((axis) => positions[corner * 3 + axis] - normals[corner * 3 + axis] * across);
            foot[1] -= up * height;
            expect(foot[0]).toBeCloseTo(3);
            expect(foot[1]).toBeCloseTo(2);
            expect(foot[2]).toBeCloseTo(5);
        }
        expect(batcher.layoutTriangles).toBe(20);
    });
});

describe('MeshBatcher small round things', () => {
    /** What `draw` draws and weighs at the finest detail, over what it does at detail 1. */
    const finerBy = (draw: (batcher: MeshBatcher) => void) => {
        const [plain, fine] = [1, 1.5].map((detail) => {
            const batcher = new MeshBatcher([0, 0], detail);
            draw(batcher);
            return { drawn: batcher.triangleCount, weight: batcher.layoutTriangles };
        });
        return { drawn: fine.drawn / plain.drawn, weight: fine.weight / plain.weight };
    };

    test('get no finer sides than they ask for, and weigh the same at every detail', () => {
        for (const draw of [
            (batcher: MeshBatcher) => batcher.sphere('rubber', [0, 0, 0], 0.03, 8),
            (batcher: MeshBatcher) => batcher.tube('rubber', [0, 0, 0], [0, 1, 0], 0.015, 8),
            (batcher: MeshBatcher) => batcher.cylinder('rubber', [0, 0], 0.015, [0, 1], { segments: 8 }),
        ]) {
            const { drawn, weight } = finerBy(draw);
            expect(drawn).toBe(1);
            expect(weight).toBeGreaterThan(0.85);
            expect(weight).toBeLessThan(1.15);
        }
    });

    test('leave larger ones to grow rounder', () => {
        expect(finerBy((batcher) => batcher.sphere('rubber', [0, 0, 0], 0.4, 8)).drawn).toBeGreaterThan(1.5);
    });
});
