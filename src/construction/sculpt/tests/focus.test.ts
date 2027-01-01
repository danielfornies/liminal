import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/geometry';
import { figureSolid } from '../../props/figures';
import { capsule, intersect, placed, roundBox, type Solid, smoothUnion, sphere, subtract } from '../sdf';
import { meshSolid, type SculptedMesh } from '../surfaceNets';

const dancer = (): Solid => figureSolid('dancingUp', 'classical', 'slight');

/** Three dancers run together at the waist, and cut off at the knee. */
const crowd = (): Solid => {
    const bodies = [0, 1, 2].map((index) =>
        placed(dancer(), {
            at: [Math.sin(index * 2) * 0.15, 0, Math.cos(index * 2) * 0.15],
            turn: [0.3, index * 2, 0],
        }),
    );
    const melted = smoothUnion(0.12, capsule([0, 0.35, 0], [0, 1.25, 0], 0.3), ...bodies);
    return intersect(melted, roundBox([0, 1.5, 0], [2, 1, 2]));
};

const farthestApart = (a: Float32Array, b: Float32Array): number =>
    a.reduce((most, value, index) => Math.max(most, Math.abs(value - b[index])), 0);

const expectAlike = (mesh: SculptedMesh, other: SculptedMesh): void => {
    expect(mesh.positions.length).toBeGreaterThan(0);
    expect(mesh.positions.length).toBe(other.positions.length);
    expect(farthestApart(mesh.positions, other.positions)).toBeLessThan(0.001);
    expect(farthestApart(mesh.normals, other.normals)).toBeLessThan(0.05);
};

describe('a solid narrowed to what lies near', () => {
    it('is meshed as it is when every part is asked about every point', () => {
        const { field, bounds } = crowd();
        expectAlike(meshSolid(crowd(), 0.05), meshSolid({ field, bounds }, 0.05));
    });

    it('is whole again once it is meshed', () => {
        const [meshed, untouched] = [crowd(), crowd()];
        meshSolid(meshed, 0.05);
        const points: Vec3[] = [
            [0, 1, 0],
            [0.6, 0.6, -0.2],
            [-0.4, 1.9, 0.3],
            [3, 3, 3],
        ];
        for (const point of points) expect(meshed.field(...point)).toBe(untouched.field(...point));
    });

    it('may stand in two places at once', () => {
        const pair = subtract(
            smoothUnion(0.02, sphere([0, 0, 0], 0.2), sphere([0.25, 0, 0], 0.1)),
            sphere([0, 0.2, 0], 0.08),
        );
        const both = smoothUnion(0, pair, placed(pair, { at: [0.9, 0, 0] }));
        const { field, bounds } = both;
        expectAlike(meshSolid(both, 0.03), meshSolid({ field, bounds }, 0.03));
    });
});
