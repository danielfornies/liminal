import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addBamboo } from '../props/japaneseProps';

/** A clump of bamboo drawn at `detail`: how many triangles its culms take, and what it weighs in its room. */
const clumpAt = (detail: number) => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'japaneseGarden', archetype: 'bambooGrove' });
    const context = new ChunkContext(layout.commitInfo({ x: 2, z: 3 }), detail);
    addBamboo(context, { position: [8, 8], turns: 0 }, 9);
    const triangles = (key: string) =>
        context.mesh
            .entries()
            .filter(({ slot }) => slot.material === key)
            .reduce((sum, { positions }) => sum + positions.length / 9, 0);
    return { culms: triangles('bambooCulm'), leaves: triangles('bambooLeaf'), weight: context.mesh.layoutTriangles };
};

describe('bamboo', () => {
    test.each([1, 1.5])('has culms of five sides, open at their joints, at detail %d', (detail) => {
        const { culms } = clumpAt(detail);
        // Two to four culms of six lengths each, two triangles a side.
        expect([2, 3, 4].map((count) => count * 6 * 5 * 2)).toContain(culms);
    });

    test('weighs in its room as closed culms do, so no grove holds anything else on their account', () => {
        const { culms, leaves, weight } = clumpAt(1);
        expect(weight).toBeCloseTo(culms * 2 + leaves);
    });
});
