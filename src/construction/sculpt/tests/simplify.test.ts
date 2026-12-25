import { ellipsoid, subtract } from '../sdf';
import { simplified } from '../simplify';
import { meshSolid, type SculptedMesh } from '../surfaceNets';

const bowl = meshSolid(
    subtract(ellipsoid([0, 0, 0], [0.1, 0.1, 0.1]), ellipsoid([0, 0.1, 0], [0.05, 0.05, 0.05]), 0.03),
    0.012,
);

/** The corners of each triangle, named by where they stand. */
const trianglesOf = ({ positions }: SculptedMesh): string[][] =>
    Array.from({ length: positions.length / 9 }, (_, triangle) =>
        [0, 3, 6].map((corner) => positions.slice(triangle * 9 + corner, triangle * 9 + corner + 3).join()),
    );

/** How much a closed mesh holds. */
const volumeOf = ({ positions: p }: SculptedMesh): number => {
    let volume = 0;
    for (let i = 0; i < p.length; i += 9)
        volume +=
            p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) +
            p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8]) +
            p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
    return volume / 6;
};

describe('simplified', () => {
    const thin = simplified(bowl, 0.3);

    test('leaves about the share of triangles it was asked for', () => {
        const share = thin.positions.length / bowl.positions.length;
        expect(share).toBeLessThanOrEqual(0.3);
        expect(share).toBeGreaterThan(0.28);
        expect(thin.normals.length).toBe(thin.positions.length);
    });

    test('leaves no hole: every edge is walked once each way', () => {
        const edges = trianglesOf(thin).flatMap(([a, b, c]) => [`${a}|${b}`, `${b}|${c}`, `${c}|${a}`]);
        const walked = new Set(edges);
        expect(walked.size).toBe(edges.length);
        expect(edges.every((edge) => walked.has(edge.split('|').reverse().join('|')))).toBe(true);
    });

    test('keeps the shape, hollow and all', () => {
        expect(Math.abs(volumeOf(thin) / volumeOf(bowl) - 1)).toBeLessThan(0.05);
    });
});
