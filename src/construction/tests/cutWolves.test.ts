import { describe, expect, test } from 'vitest';
import { MeshBatcher } from '../MeshBatcher';
import { type CutWolfSlip, cutWolfPoses, drawCutWolf } from '../props/cubistBeasts';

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
});
