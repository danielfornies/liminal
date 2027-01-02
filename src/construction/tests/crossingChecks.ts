import { dealt } from '../../../scripts/tests/dealt';
import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drawChunk, transferablesOf } from '../buildChunk';
import { roomsUnderTest } from './roomsUnderTest';

const shareFiles = Object.keys(import.meta.glob('./crossing.*.test.ts'));

/**
 * Workers draw the chunks the player walks towards, so what a chunk asks of a worker and what the worker
 * answers must cross between threads whole: plain data, with no functions and no class instances.
 */
export const checkCrossingShare = (fileUrl: string): void => {
    const rooms = dealt(roomsUnderTest, fileUrl, shareFiles);
    test.each(rooms)('%s crosses between threads unchanged', (id) => {
        const layout = new WorldLayout(5, emptySave(), { zone: archetypes[id].zone, archetype: id });
        const info = layout.commitInfo({ x: 2, z: 3 });
        expect(structuredClone(info)).toStrictEqual(info);

        const drawn = drawChunk(info, 1, { always: true });
        expect(structuredClone(drawn)).toStrictEqual(drawn);
        const buffers = transferablesOf(drawn);
        expect(buffers.length).toBeGreaterThan(0);
        expect(new Set(buffers).size).toBe(buffers.length);
    });

    // Vitest fails a file with no tests, as this one may be left when only some rooms are built.
    if (rooms.length === 0) test.skip('draws no room of those under test', () => {});
};
