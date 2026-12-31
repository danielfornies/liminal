import { archetypes } from '../../design/archetypes';
import { qualityPresets } from '../../rendering/quality';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { testedAt } from './roomsUnderTest';

const procession = (seed: number, variant: number) => {
    const layout = new WorldLayout(seed, emptySave(), { zone: 'sea', archetype: 'seaProcession' });
    const info = layout.commitInfo(testedAt('seaProcession', { x: 2, z: 3 }));
    const context = new ChunkContext(
        { ...info, record: { ...info.record, variant } },
        qualityPresets.high.geometryDetail,
    );
    archetypes.seaProcession.build(context);
    const triangles = context.mesh
        .entries()
        .filter(({ slot }) => slot.seen?.kind !== 'beyond')
        .reduce((sum, { positions }) => sum + positions.length / 9, 0);
    const stands = context
        .contents()
        .colliders.flatMap((collider) => (collider.shape === 'circle' ? [collider.center] : []));
    const [x0, z0] = context.origin;
    return { triangles, stands: stands.map(([x, z]) => [x - x0, z - z0]) };
};

test('whoever comes round among those going down has them on either side, room to get up between, and no more than can be drawn', () => {
    for (const seed of [5, 21, 88]) {
        const { triangles, stands } = procession(seed, 1);
        const near = stands.map(([x, z]) => Math.hypot(x - 8, z - 8)).sort((a, b) => a - b);
        expect(near.length).toBeGreaterThanOrEqual(10);
        expect(near[0]).toBeGreaterThan(0.9);
        expect(near.filter((away) => away < 4).length).toBeGreaterThanOrEqual(3);
        expect(triangles).toBeLessThan(150_000);
        expect(triangles).toBeGreaterThan(procession(seed, 0).triangles);
    }
});
