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
    ];

    test.each(cases)('%s faces outwards, also inside a turned frame', (_, draw) => {
        const plain = new MeshBatcher([0, 0]);
        draw(plain);
        expect(outwardFraction(plain)).toBeGreaterThan(0.99);
        const framed = new MeshBatcher([0, 0]);
        framed.withFrame({ position: [3, 4], turns: 3 }, () => draw(framed));
        expect(outwardFraction(framed)).toBeGreaterThan(0.99);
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
