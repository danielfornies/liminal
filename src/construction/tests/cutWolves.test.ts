import { describe, expect, test } from 'vitest';
import { wolfBreeds } from '../../design/wolfBreeds';
import { typedKeys } from '../../shared/objects';
import { MeshBatcher } from '../MeshBatcher';
import {
    type CutWolf,
    type CutWolfSlip,
    cutWolfPoses,
    drawCutWolf,
    type UnderPaws,
    wolfFrameOf,
} from '../props/cubistBeasts';
import { huntingWolves } from '../props/huntingWolf';

const slips: readonly CutWolfSlip[] = [0, 1, 2];
const breeds = typedKeys(wolfBreeds);
const every = breeds.flatMap((breed) => cutWolfPoses.map((pose) => ({ breed, pose })));

const drawn = (wolf: CutWolf): MeshBatcher => {
    const mesh = new MeshBatcher([0, 0], 1, 0);
    drawCutWolf(mesh, wolf);
    return mesh;
};

describe('the wolves cut from stone', () => {
    test.each(every)('have no lit eyes, $breed $pose: they are stone and teeth, and nothing else', (wolf) => {
        for (const slip of slips) {
            const materials = drawn({ ...wolf, slip, material: 'basalt' })
                .entries()
                .map(({ slot }) => slot.material);
            expect(materials).toContain('basalt');
            expect(materials.filter((material) => material !== 'basalt' && material !== 'bone')).toEqual([]);
        }
    });

    test.each(every)('stand with every paw on a slope, $breed $pose', (wolf) => {
        const slope = ([x, z]: readonly [number, number]) => 0.3 * z - 0.2 * x;
        const { size } = wolfBreeds[wolf.breed];
        const feet = wolfFrameOf(wolf.pose, wolf.breed).feet.map(([x, y, z]) => [x * size, y, z * size] as const);
        const ground = feet.map(([x, , z]) => slope([x, z])) as unknown as UnderPaws;
        const corners: number[][] = [];
        drawn({ ...wolf, ground }).eachTriangle((positions, start) => {
            for (let corner = start; corner < start + 9; corner += 3) corners.push(positions.slice(corner, corner + 3));
        });
        for (const [x, y, z] of feet) {
            // What is round a paw that stands, not one lifted.
            if (y > 0) continue;

            const near = corners.filter(([cx, , cz]) => Math.hypot(cx - x, cz - z) < 0.06 * size);
            const lowest = Math.min(...near.map(([, height]) => height));
            expect(Math.abs(lowest - slope([x, z]))).toBeLessThan(0.02 * size);
        }
    });

    test.each(cutWolfPoses)('weigh the same on their room whichever wolf it is, %s, on a slope or not', (pose) => {
        for (const slip of slips) {
            const weights = breeds.flatMap((breed) =>
                [undefined, [0.1, 0, 0.1, 0] as const].map(
                    (ground) => drawn({ pose, breed, slip, ground }).layoutTriangles,
                ),
            );
            expect(new Set(weights).size).toBe(1);
        }
    });
});

describe('the eyes of a wolf that is alive', () => {
    test.each(breeds)('are level and the same on both sides: %s', (breed) => {
        const [left, right] = huntingWolves[breed].eyes;
        for (const part of ['at', 'facing'] as const) {
            expect(left[part][0]).toBeCloseTo(-right[part][0], 9);
            expect(left[part][1]).toBeCloseTo(right[part][1], 9);
            expect(left[part][2]).toBeCloseTo(right[part][2], 9);
        }
    });
});
