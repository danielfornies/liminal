import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { addOddities } from '../../design/oddities';
import { overgrowthConfig } from '../../design/overgrowth';
import { workWalls } from '../../design/wallWorks';
import { lightTheDark } from '../../design/wayLights';
import { qualityPresets } from '../../rendering/quality';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';
import { roomsUnderTest, testedAt } from './roomsUnderTest';

/**
 * About 30 chunks are in view at once, so what one chunk costs the GPU decides the frame rate. Drawn at the
 * highest preset's detail, these caps keep a world of the busiest archetype near three million
 * triangles, even with an oddity in every room. Where nature has turned, a room may spend its overgrowth's
 * allowance on top of the average, never past the most. A frame costs mostly its pixels, but triangles are
 * drawn again for the floor's mirror and the sun's shadows.
 */
const budget = { averageTriangles: 100_000, mostTriangles: 150_000, mostLights: 32 };
const detail = qualityPresets.high.geometryDetail;
const seeds = [5, 88];
const chunksPerSeed = 5;

const trianglesOf = (context: ChunkContext): number =>
    context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);

/** Triangles and lights of a few rooms of archetype `id`, each with an oddity and nature turned `overgrowth` far. */
const countsOf = (id: ArchetypeId, overgrowth?: number) =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id, overgrowth });
        return Array.from({ length: chunksPerSeed }, (_, index) => {
            const context = new ChunkContext(layout.commitInfo(testedAt(id, { x: 2 + index * 2, z: 3 })), detail);
            archetypes[id].build(context);
            addOddities(context, { always: true });
            workWalls(context);
            buildShell(context);
            lightTheDark(context);
            return { triangles: trianglesOf(context), lights: context.contents().fixtures.length };
        });
    });

/** Checks rooms against the budget, their average allowed `more` where nature has turned in them. */
const expectWithinBudget = (counts: ReturnType<typeof countsOf>, more = 0) => {
    const average = counts.reduce((sum, count) => sum + count.triangles, 0) / counts.length;
    expect(average).toBeLessThanOrEqual(budget.averageTriangles + more);
    expect(Math.max(...counts.map((count) => count.triangles))).toBeLessThanOrEqual(budget.mostTriangles);
    expect(Math.max(...counts.map((count) => count.lights))).toBeLessThanOrEqual(budget.mostLights);
};

/** Rooms where nature grows thickest, so turning it costs most. */
const leafy = roomsUnderTest.filter((id) => archetypes[id].zone === 'forest' || archetypes[id].zone === 'field');

describe('chunk budget', () => {
    test.each(roomsUnderTest)('%s stays within the triangle and light budget', (id) =>
        expectWithinBudget(countsOf(id)),
    );

    test.each(leafy)('%s stays within it, and nature’s allowance, with nature turned as far as it goes', (id) =>
        expectWithinBudget(countsOf(id, 1), overgrowthConfig.allowance),
    );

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
