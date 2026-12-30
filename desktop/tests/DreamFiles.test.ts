import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DreamFiles } from '../src/DreamFiles.ts';

describe('DreamFiles', () => {
    let folder = '';
    beforeEach(async () => {
        folder = await mkdtemp(join(tmpdir(), 'dreams-'));
    });
    afterEach(() => rm(folder, { recursive: true }));

    test('keeps a dream whole, and shows its card', async () => {
        const files = new DreamFiles(join(folder, 'dreams'));
        expect(await files.cards()).toEqual([]);
        expect(await files.save('a')).toBeUndefined();
        await files.put('a', { seed: 1, name: 'Île\n' }, '{"chunks":{}}\n');
        expect(await files.cards()).toEqual([{ seed: 1, name: 'Île\n' }]);
        expect(await new DreamFiles(join(folder, 'dreams')).save('a')).toBe('{"chunks":{}}\n');
        await files.delete('a');
        expect(await files.cards()).toEqual([]);
        expect(await files.save('a')).toBeUndefined();
    });

    test('keeps the last of several written at once, and one file to a dream', async () => {
        const files = new DreamFiles(folder);
        for (let i = 0; i < 20; i++) void files.put('a', { i }, `${i}`);
        await files.settled();
        expect(await files.save('a')).toBe('19');
        expect(await readdir(folder)).toHaveLength(1);
    });

    test('names a file for a dream of any length', async () => {
        const files = new DreamFiles(folder);
        const key = `liminal.world.1.custom:${'grandPool,'.repeat(100)}`;
        await files.put(key, {}, 'walked');
        expect(await files.save(key)).toBe('walked');
    });

    test('passes over a file that is no dream', async () => {
        const files = new DreamFiles(folder);
        await files.put('a', { seed: 1 }, 'walked');
        await writeFile(join(folder, 'broken.dream'), '{"key":"b","ca');
        expect(await files.cards()).toEqual([{ seed: 1 }]);
    });
});
