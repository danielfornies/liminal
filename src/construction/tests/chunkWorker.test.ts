import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { typedKeys } from '../../shared/objects';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drawChunk, transferablesOf } from '../buildChunk';

/**
 * Workers draw the chunks the player walks towards, so what a chunk asks of a worker and what the worker
 * answers must cross between threads whole: plain data, with no functions and no class instances.
 */
describe('drawing a chunk in a worker', () => {
    test.each(typedKeys(archetypes) as ArchetypeId[])('%s crosses between threads unchanged', (id) => {
        const layout = new WorldLayout(5, emptySave(), { zone: archetypes[id].zone, archetype: id });
        const info = layout.commitInfo({ x: 2, z: 3 });
        expect(structuredClone(info)).toStrictEqual(info);

        const drawn = drawChunk(info, 1, { always: true });
        expect(structuredClone(drawn)).toStrictEqual(drawn);
        const buffers = transferablesOf(drawn);
        expect(buffers.length).toBeGreaterThan(0);
        expect(new Set(buffers).size).toBe(buffers.length);
    });
});
