import { dealt } from '../../../scripts/tests/dealt';
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { leaveMark } from '../../design/moodMarks';
import { showNeglect } from '../../design/neglect';
import { addOddities } from '../../design/oddities';
import { overgrowthConfig } from '../../design/overgrowth';
import { workWalls } from '../../design/wallWorks';
import { lightTheDark } from '../../design/wayLights';
import { qualityPresets } from '../../rendering/quality';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';
import { heldByTurns, roomsUnderTest, testedAt } from './roomsUnderTest';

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

/** What a room draws from near by. What stands in for some of it far off is never drawn along with it. */
const trianglesOf = (context: ChunkContext): number =>
    context.mesh
        .entries()
        .filter(({ slot }) => slot.seen?.kind !== 'beyond')
        .reduce((sum, entry) => sum + entry.positions.length / 9, 0);

/** Triangles and lights of a few rooms of archetype `id`, each with an oddity and nature turned `overgrowth` far. */
const countsOf = (id: ArchetypeId, overgrowth?: number) =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id, overgrowth });
        return Array.from({ length: chunksPerSeed }, (_, index) => {
            const context = new ChunkContext(
                heldByTurns(layout.commitInfo(testedAt(id, { x: 2 + index * 2, z: 3 })), index),
                detail,
            );
            archetypes[id].build(context);
            addOddities(context, { always: true });
            leaveMark(context);
            workWalls(context);
            showNeglect(context);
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

/** Every check of the budget, each named as its failures are. */
const checks: { title: string; check: () => void }[] = [
    ...roomsUnderTest.map((id) => ({
        title: `${id} stays within the triangle and light budget`,
        check: () => expectWithinBudget(countsOf(id)),
    })),
    ...leafy.map((id) => ({
        title: `${id} stays within it, and nature’s allowance, with nature turned as far as it goes`,
        check: () => expectWithinBudget(countsOf(id, 1), overgrowthConfig.allowance),
    })),
    {
        title: 'lower geometry detail builds fewer triangles',
        check: () => {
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
        },
    },
];

const shareFiles = Object.keys(import.meta.glob('./budget.*.test.ts'));

/** Checks the rooms dealt to the file at `fileUrl` against the budget. */
export const checkBudgetShare = (fileUrl: string): void => {
    const share = dealt(checks, fileUrl, shareFiles);
    describe('chunk budget', () => {
        for (const { title, check } of share) test(title, check);
        // Vitest fails a file with no tests, as this one may be left when only some rooms are built.
        if (share.length === 0) test.skip('weighs no room of those under test', () => {});
    });
};
