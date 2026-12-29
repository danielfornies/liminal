import { describe, expect, it } from 'vitest';
import { cross, dot, minus, unit } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import { drawBlade, drawPlate, drawRim, type Hub } from '../elements/turnedParts';
import { MeshBatcher } from '../MeshBatcher';

/** Every triangle `draw` draws: its middle, the way its winding faces, and the way its first corner is lit. */
const facesOf = (draw: (mesh: MeshBatcher) => void) => {
    const mesh = new MeshBatcher([0, 0]);
    draw(mesh);
    return mesh.entries().flatMap(({ positions, normals }) =>
        Array.from({ length: positions.length / 9 }, (_, triangle) => {
            const [a, b, c] = [0, 3, 6].map(
                (corner) => [...positions.subarray(triangle * 9 + corner, triangle * 9 + corner + 3)] as Vec3,
            );
            const middle: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
            const lit = [...normals.subarray(triangle * 9, triangle * 9 + 3)] as Vec3;
            return { middle, wound: unit(cross(minus(b, a), minus(c, a))), lit };
        }),
    );
};

describe('rims', () => {
    it.each(['x', 'y', 'z'] as const)('a ring about %s faces out of its iron on every side', (axis) => {
        const along = { x: 0, y: 1, z: 2 }[axis];
        const faces = facesOf((mesh) =>
            drawRim(
                mesh,
                'chrome',
                { center: [0, 0, 0], axis },
                [
                    [1, -0.1],
                    [1, 0.1],
                    [0.8, 0.1],
                    [0.8, -0.1],
                    [1, -0.1],
                ],
                24,
            ),
        );
        expect(faces).toHaveLength(24 * 4 * 2);
        for (const { middle, wound, lit } of faces) {
            expect(dot(wound, lit)).toBeGreaterThan(0.9);
            const out = middle.map((value, index) => (index === along ? 0 : value)) as Vec3;
            // The middle of the iron is 0.9 out, level with the hub.
            const iron = unit(out).map((value) => value * 0.9) as Vec3;
            expect(dot(minus(middle, iron), wound)).toBeGreaterThan(0);
        }
    });
});

describe('plate', () => {
    const rows: Vec3[][] = [0, 1, 2].map((y) => [0, 1, 2].map((x): Vec3 => [x, y, Math.sin(x) * 0.2]));

    it('is seen from both sides, and wound the way it is lit', () => {
        const faces = facesOf((mesh) => drawPlate(mesh, 'chrome', rows));
        expect(faces).toHaveLength(16);
        expect(faces.filter(({ wound }) => wound[2] > 0)).toHaveLength(8);
        for (const { wound, lit } of faces) expect(dot(wound, lit)).toBeGreaterThan(0.8);
    });

    it('is seen from one side for half as much', () => {
        expect(facesOf((mesh) => drawPlate(mesh, 'chrome', rows, { isOneSided: true }))).toHaveLength(8);
    });

    it.each(['x', 'y', 'z'] as const)('a twisted blade about %s is wound the way it is lit', (axis) => {
        const hub: Hub = { center: [3, 4, 5], axis };
        const sections = [
            { reach: 0.2, chord: 0.3, pitch: 0.8 },
            { reach: 1, chord: 0.5, pitch: 0.3 },
        ];
        // Few pieces to so sharp a twist: each is lit a good way off its own plane.
        for (const { wound, lit } of facesOf((mesh) => drawBlade(mesh, 'chrome', hub, 0.7, sections)))
            expect(dot(wound, lit)).toBeGreaterThan(0.6);
    });
});
