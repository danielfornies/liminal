import { archetypes } from '../../design/archetypes';
import { overgrowthOf } from '../../design/overgrowth';
import { SeededRandom } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { drawTurned, natureTurns } from '../elements/overgrowth';
import { addTree } from '../props/forestProps';

const forestInfo = (overgrowth?: number): ChunkInfo => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'forest', archetype: 'forestPath' });
    const info = layout.commitInfo({ x: 4, z: 3 });
    return overgrowth === undefined ? info : { ...info, overgrowth };
};

const drawTree = (context: ChunkContext) =>
    addTree(context, { position: [0, 0], turns: 0 }, { kind: 'broadleaf', height: 10, girth: 0.35 });

describe('nature turning', () => {
    test.each(natureTurns)('a tree %s draws from the room’s stream as a whole one does', (turn) => {
        const whole = new ChunkContext(forestInfo(0));
        whole.withFrame({ position: [8, 8], turns: 0 }, () => drawTree(whole));
        const turned = new ChunkContext(forestInfo(0));
        turned.withFrame({ position: [8, 8], turns: 0, decay: 'whole' }, () =>
            drawTurned(
                turned,
                { turn, form: 'tree', amount: 1, random: new SeededRandom(7), girth: 0.35, ceiling: 18 },
                () => drawTree(turned),
            ),
        );
        expect(turned.random.next()).toBe(whole.random.next());
        expect(turned.mesh.triangleCount).toBeGreaterThan(0);
    });

    test('a room overgrown is built the same each time, and holds more than one left alone', () => {
        const build = (overgrowth: number) => {
            const context = new ChunkContext(forestInfo(overgrowth));
            archetypes.forestPath.build(context);
            return context.mesh.triangleCount;
        };
        expect(build(1)).toBe(build(1));
        expect(build(1)).toBeGreaterThan(build(0));
    });

    test('never turns at home', () => {
        const layout = new WorldLayout(5, emptySave());
        const bedroom = new ChunkContext(layout.commitInfo({ x: 0, z: 0 }));
        expect(bedroom.info.record.zone).toBe('bedroom');
        expect(overgrowthOf(bedroom)).toBe(0);
    });
});
