import { describe, expect, test } from 'vitest';
import { MeshBatcher } from '../MeshBatcher';
import { type CutWolfSlip, cutWolfPoses, drawCutWolf, type UnderPaws, wolfFrames } from '../props/cubistBeasts';

const slips: readonly CutWolfSlip[] = [0, 1, 2];

describe('the wolves cut from stone', () => {
    test.each(cutWolfPoses)('have no lit eyes, %s: they are stone and teeth, and nothing else', (pose) => {
        for (const slip of slips) {
            const mesh = new MeshBatcher([0, 0], 1, 0);
            drawCutWolf(mesh, { pose, slip, material: 'basalt' });
            const materials = mesh.entries().map(({ slot }) => slot.material);
            expect(materials).toContain('basalt');
            expect(materials.filter((material) => material !== 'basalt' && material !== 'bone')).toEqual([]);
        }
    });

    test.each(cutWolfPoses)('stand with every paw on a slope, %s, and weigh what they do on level ground', (pose) => {
        const slope = ([x, z]: readonly [number, number]) => 0.3 * z - 0.2 * x;
        const { feet } = wolfFrames[pose];
        const ground = feet.map(([x, , z]) => slope([x, z])) as unknown as UnderPaws;
        const drawn = [undefined, ground].map((under) => {
            const mesh = new MeshBatcher([0, 0], 1, 0);
            drawCutWolf(mesh, { pose, ground: under });
            return mesh;
        });
        expect(drawn[1].layoutTriangles).toBe(drawn[0].layoutTriangles);
        const corners: number[][] = [];
        drawn[1].eachTriangle((positions, start) => {
            for (let corner = start; corner < start + 9; corner += 3) corners.push(positions.slice(corner, corner + 3));
        });
        for (const [x, y, z] of feet) {
            // What is round a paw that stands, not one lifted.
            if (y > 0) continue;

            const near = corners.filter(([cx, , cz]) => Math.hypot(cx - x, cz - z) < 0.06);
            const lowest = Math.min(...near.map(([, height]) => height));
            expect(Math.abs(lowest - slope([x, z]))).toBeLessThan(0.02);
        }
    });
});
