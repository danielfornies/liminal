import { decayed, decayKinds } from '../degenerate';
import { capsule, smoothUnion, sphere, subtract } from '../sdf';
import { meshSolid } from '../surfaceNets';

const trianglesOf = (positions: Float32Array) => positions.length / 9;

describe('meshSolid', () => {
    test('puts the surface of a sphere on its radius, with normals pointing out', () => {
        const { positions, normals } = meshSolid(sphere([0.2, 0.5, -0.1], 0.4), 0.05);
        expect(trianglesOf(positions)).toBeGreaterThan(500);
        for (let v = 0; v < positions.length; v += 3) {
            const offset = [positions[v] - 0.2, positions[v + 1] - 0.5, positions[v + 2] + 0.1];
            const radius = Math.hypot(...offset);
            expect(radius).toBeCloseTo(0.4, 1);
            const outward = offset.reduce((sum, value, axis) => sum + (value / radius) * normals[v + axis], 0);
            expect(outward).toBeGreaterThan(0.95);
        }
    });

    test('winds every triangle to face along its normals', () => {
        const solid = subtract(
            smoothUnion(0.1, sphere([0, 0, 0], 0.5), capsule([0, 0, 0], [0.8, 0.3, 0], 0.15)),
            sphere([0, 0.5, 0], 0.25),
        );
        const { positions, normals } = meshSolid(solid, 0.04);
        for (let t = 0; t < positions.length; t += 9) {
            const e1 = [0, 1, 2].map((axis) => positions[t + 3 + axis] - positions[t + axis]);
            const e2 = [0, 1, 2].map((axis) => positions[t + 6 + axis] - positions[t + axis]);
            const face = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            // Sharp creases bend single vertex normals away from the face; their sum still faces it.
            const facing = [0, 1, 2].reduce(
                (sum, axis) => sum + face[axis] * (normals[t + axis] + normals[t + 3 + axis] + normals[t + 6 + axis]),
                0,
            );
            expect(facing).toBeGreaterThanOrEqual(0);
        }
    });

    test('a coarser grid meshes the same solid in fewer triangles', () => {
        const solid = sphere([0, 0, 0], 0.5);
        expect(trianglesOf(meshSolid(solid, 0.1).positions)).toBeLessThan(
            trianglesOf(meshSolid(solid, 0.05).positions),
        );
    });
});

describe('decayed', () => {
    const body = capsule([0, 0.2, 0], [0, 1.6, 0], 0.2);

    test.each(decayKinds)('%s leaves the shape below where decay starts untouched', (kind) => {
        const solid = decayed(body, { kind, seed: 2, from: 0.8, to: 1.6, axis: [0, 1, 0] });
        for (const y of [0.3, 0.5, 0.7])
            for (const x of [-0.3, -0.1, 0, 0.15, 0.3])
                expect(solid.field(x, y, 0.05) < 0).toBe(body.field(x, y, 0.05) < 0);
    });
});
