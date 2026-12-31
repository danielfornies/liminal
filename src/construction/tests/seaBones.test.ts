import { describe, expect, test } from 'vitest';
import { archetypes } from '../../design/archetypes';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';

/** Rooms of the deep off one coast in which something has left its jaws, and the first bones of its back. */
const jaws: readonly Vec2[] = [
    [1, 14],
    [6, 13],
    [10, 14],
    [-2, 14],
];

/** The height of every corner of bone, and where it is, in chunk coordinates. */
const bonesOf = (context: ChunkContext) =>
    context.mesh
        .entries()
        .filter(({ slot }) => slot.material === 'seaBone')
        .flatMap(({ positions }) =>
            Array.from({ length: positions.length / 3 }, (_, corner) => ({
                at: [positions[corner * 3], positions[corner * 3 + 2]] satisfies Vec2,
                height: positions[corner * 3 + 1],
            })),
        );

describe('the jaws in the deep', () => {
    test.each(jaws)('stand and lie on the bed, not over it, at %i, %i', (x, z) => {
        const info = new WorldLayout(7, emptySave(), { zone: 'sea' }).commitInfo({ x, z });
        expect(info.record.archetype).toBe('seaJaws');
        const context = new ChunkContext(info);
        archetypes.seaJaws.build(context);
        const bones = bonesOf(context);
        // Each foot of the jaws and each joint of the back stops whoever walks into it, and so says where it is.
        const stops = context
            .contents()
            .colliders.flatMap((collider) => (collider.shape === 'circle' ? [collider] : []))
            .map(({ center: [worldX, worldZ], radius }) => ({
                center: [worldX - x * context.size, worldZ - z * context.size] satisfies Vec2,
                radius,
            }))
            .map(({ center, radius }) => ({
                center,
                within: bones.filter(({ at }) => Math.hypot(at[0] - center[0], at[1] - center[1]) < radius),
            }))
            .filter(({ within }) => within.length);
        expect(stops.length).toBeGreaterThanOrEqual(7);
        for (const { center, within } of stops) {
            const lowest = Math.min(...within.map(({ height }) => height));
            expect(lowest).toBeLessThan(context.groundHeight(center) + 0.02);
        }
    });
});
