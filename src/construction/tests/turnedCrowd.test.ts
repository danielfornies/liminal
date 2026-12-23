import { turnedConfig } from '../../design/turnedAway';
import type { ChunkInfo } from '../../types/chunk';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import type { ChunkContext } from '../ChunkContext';
import { MeshBatcher } from '../MeshBatcher';
import { checkRooms } from './archetypeChecks';

const halls = ['sculptureHall', 'stoneHall'] as const;

const turnedRooms = (archetype: (typeof halls)[number], turned: 'away' | 'towards'): ChunkInfo[] =>
    [3, 41, 977].flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: 'gallery', archetype, turned });
        return [3, 5, 7, 9].map((x) => layout.commitInfo({ x, z: -5 }));
    });

/** A room as assembled, and how many turned figures were drawn for it. */
const assembled = (info: ChunkInfo): { info: ChunkInfo; context: ChunkContext; figures: number } => {
    const scan = vi.spyOn(MeshBatcher.prototype, 'scan');
    const context = assembleChunk(info, 1.5);
    const figures = scan.mock.calls.filter(([, , coarse]) => coarse).length;
    scan.mockRestore();
    return { info, context, figures };
};

const trianglesOf = (context: ChunkContext): number =>
    context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);

describe.each(halls)('a turned %s', (archetype) => {
    let built: ReturnType<typeof assembled>[] = [];
    checkRooms(`turned ${archetype}`, () => {
        built = (['away', 'towards'] as const).flatMap((turned) => turnedRooms(archetype, turned).map(assembled));
        return built;
    });

    test('holds a crowd, within the triangle budget', () => {
        for (const { context, figures } of built) {
            // Its own two or more statues, and the crowd.
            expect(figures).toBeGreaterThanOrEqual(turnedConfig.crowd.least + 2);
            expect(trianglesOf(context)).toBeLessThanOrEqual(150_000);
        }
    });

    test('is built unturned where the floor takes too few', () => {
        const [info] = turnedRooms(archetype, 'away');
        const { turned, wayIn, ...record } = info.record;
        const crowd = turnedConfig.crowd as { least: number };
        const { least } = crowd;
        crowd.least = 99;
        const refused = assembled(info);
        crowd.least = least;
        expect(refused.context.info.record.turned).toBeUndefined();
        expect(trianglesOf(refused.context)).toBe(trianglesOf(assembled({ ...info, record }).context));
    });
});
