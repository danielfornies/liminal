import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveGame } from '../src/gameFiles.ts';

describe('serveGame', () => {
    let parent = '';
    let serve: ReturnType<typeof serveGame>;
    beforeAll(async () => {
        parent = await mkdtemp(join(tmpdir(), 'game-'));
        await mkdir(join(parent, 'game'));
        await writeFile(join(parent, 'secret.txt'), 'secret');
        await writeFile(join(parent, 'game/index.html'), 'page');
        await writeFile(join(parent, 'game/clip.m4a'), '0123456789');
        serve = serveGame(join(parent, 'game'));
    });
    afterAll(() => rm(parent, { recursive: true }));
    const ask = (path: string, range?: string) =>
        serve(new Request(`http://game${path}`, { headers: range ? { Range: range } : {} }));

    test('serves the page at the root, whatever world its address names', async () => {
        const response = await ask('/?seed=7');
        expect(response.headers.get('Content-Type')).toMatch('text/html');
        expect(await response.text()).toBe('page');
    });

    test.each([
        ['bytes=0-', '0123456789', 'bytes 0-9/10'],
        ['bytes=4-6', '456', 'bytes 4-6/10'],
        ['bytes=8-99', '89', 'bytes 8-9/10'],
        ['bytes=-3', '789', 'bytes 7-9/10'],
    ])('serves %s of a clip', async (range, text, contentRange) => {
        const response = await ask('/clip.m4a', range);
        expect(response.status).toBe(206);
        expect(response.headers.get('Content-Range')).toBe(contentRange);
        expect(await response.text()).toBe(text);
    });

    test('serves nothing past the end of a clip, nor from outside the game', async () => {
        expect((await ask('/clip.m4a', 'bytes=10-')).status).toBe(416);
        expect((await ask('/missing.js')).status).toBe(404);
        expect((await ask('/..%2Fsecret.txt')).status).toBe(403);
    });
});
