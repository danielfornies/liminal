import { describe, expect, it } from 'vitest';
import { MeshBatcher } from '../MeshBatcher';
import { merged } from '../merge';
import { welded } from '../weld';

const blinking = (phase: number) => ({
    material: 'strobeLamp' as const,
    animation: { kind: 'blink' as const, periodSeconds: 2, duty: 0.3, phase },
});

/** A drawing of two flat colours, three lamps out of step and a wall with a texture. */
const drawing = () => {
    const mesh = new MeshBatcher([0, 0], 1);
    mesh.box('metalDark', [0, 0, 0], [1, 1, 1]);
    mesh.box('chrome', [2, 0, 0], [3, 1, 1]);
    for (const phase of [0, 0.25, 0.5]) mesh.box(blinking(phase), [4 + phase, 0, 0], [4.1 + phase, 1, 1]);
    mesh.box('clubBrick', [6, 0, 0], [7, 1, 1]);
    return mesh.entries().map(welded);
};

/** Every triangle's corners in turn, told out in full. */
const spread = (indices: Uint32Array, values: Float32Array) =>
    Array.from(indices).flatMap((corner) => Array.from(values.subarray(corner * 3, corner * 3 + 3)));

describe('merged', () => {
    it('draws flat colours together, lamps together however they blink, and a textured wall by itself', () => {
        const { meshes } = merged(drawing());
        expect(meshes.map(({ paint, parts }) => [paint, parts.length])).toEqual([
            [undefined, 1],
            ['surface', 2],
            ['glow', 3],
        ]);
    });

    it('keeps every triangle of every batch, as views into the draws', () => {
        const before = drawing();
        const { meshes, batches } = merged(before);
        const arrays = new Set(meshes.map(({ corners }) => corners.positions));
        for (const batch of before) {
            const after = batches.find(({ slot }) => slot === batch.slot);
            if (!after) throw new Error(`${batch.slot.material} was lost`);

            expect(arrays.has(after.corners.positions)).toBe(true);
            expect(spread(after.indices, after.corners.positions)).toEqual(
                spread(batch.indices, batch.corners.positions),
            );
            expect(spread(after.indices, after.corners.normals)).toEqual(spread(batch.indices, batch.corners.normals));
        }
    });

    it('says which corners are whose, so each takes its own paint', () => {
        for (const { indices, parts, corners } of merged(drawing()).meshes) {
            expect(parts[0].from).toBe(0);
            expect(parts.at(-1)?.to).toBe(corners.positions.length / 3);
            for (const [index, part] of parts.slice(1).entries()) expect(part.from).toBe(parts[index].to);
            expect(Math.max(...indices)).toBeLessThan(corners.positions.length / 3);
        }
    });
});
