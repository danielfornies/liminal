import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { addOddities } from '../../design/oddities';
import { typedKeys } from '../../shared/objects';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';

/**
 * About 30 chunks are in view at once, so what one chunk costs the GPU decides the frame rate. These caps
 * keep a world of the busiest archetype near a million triangles at full detail, even with an oddity in
 * every room.
 */
const budget = { averageTriangles: 40_000, mostTriangles: 60_000, mostLights: 32 };
const seeds = [5, 88];
const chunksPerSeed = 5;

const trianglesOf = (context: ChunkContext): number =>
    context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);

describe('chunk budget', () => {
    test.each(typedKeys(archetypes) as ArchetypeId[])('%s stays within the triangle and light budget', (id) => {
        const counts = seeds.flatMap((seed) => {
            const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
            return Array.from({ length: chunksPerSeed }, (_, index) => {
                const context = new ChunkContext(layout.commitInfo({ x: 2 + index * 2, z: 3 }));
                archetypes[id].build(context);
                addOddities(context, { always: true });
                buildShell(context);
                return { triangles: trianglesOf(context), lights: context.contents().fixtures.length };
            });
        });
        const average = counts.reduce((sum, count) => sum + count.triangles, 0) / counts.length;
        expect(average).toBeLessThanOrEqual(budget.averageTriangles);
        expect(Math.max(...counts.map((count) => count.triangles))).toBeLessThanOrEqual(budget.mostTriangles);
        expect(Math.max(...counts.map((count) => count.lights))).toBeLessThanOrEqual(budget.mostLights);
    });

    test('lower geometry detail builds fewer triangles', () => {
        const layout = new WorldLayout(5, emptySave(), {
            zone: archetypes.mirrorGallery.zone,
            archetype: 'mirrorGallery',
        });
        const count = (detail: number) => {
            const context = new ChunkContext(layout.commitInfo({ x: 2, z: 3 }), detail);
            archetypes.mirrorGallery.build(context);
            return trianglesOf(context);
        };
        expect(count(0.5)).toBeLessThan(count(1) * 0.8);
    });
});
