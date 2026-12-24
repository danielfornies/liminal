/**
 * Photographs the real bedroom, as the exit's doorway shows it (`src/design/bedroomView.ts`), into
 * `public/bedroom/`: its colours, and how deep into the room each pixel lies. Run it again after changing the
 * bedroom, its light or the view. Needs Google Chrome:
 *
 *     node scripts/bedroom/photograph.ts
 *
 * It serves the game itself, with the running `App` within the page's reach.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { evaluate, inTab, sleep, startBrowser } from '../browser.ts';

const outputDirectory = new URL('../../public/bedroom/', import.meta.url);
/** Frames drawn before the photograph is taken, so the light has settled. */
const settleFrames = 90;
const timeoutMilliseconds = 300_000;
const started = 'await app.load();';

const server = await createServer({
    server: { port: 5291, strictPort: true, hmr: false },
    plugins: [
        {
            name: 'app-in-reach',
            enforce: 'pre',
            transform: (code, id) => {
                if (!id.endsWith('/src/App.ts')) return undefined;
                if (!code.includes(started)) throw new Error('App.ts no longer loads as this script expects');
                return code.replace(started, `Object.assign(globalThis, { runningApp: app }); ${started}`);
            },
        },
    ],
});
await server.listen();
const browser = await startBrowser();
try {
    await inTab({ width: 960, height: 540 }, async (tab) => {
        await tab.send('Page.navigate', { url: 'http://localhost:5291/?home=trusted&view=4.6,1.2,180,0' });
        const frames = () => evaluate(tab, 'Number(document.body?.dataset.frames ?? 0)').catch(() => 0);
        for (const from = Date.now(); Number(await frames()) < settleFrames; await sleep(1000))
            if (Date.now() - from > timeoutMilliseconds) throw new Error('The bedroom never settled');

        const pictures = await evaluate(
            tab,
            `import('/scripts/bedroom/inPage.ts').then((page) => page.photographBedroom(globalThis.runningApp))
                .catch((error) => ({ error: String(error?.stack ?? error) }))`,
        );
        const { colour, depth, error } = pictures as Partial<Record<'colour' | 'depth' | 'error', string>>;
        if (!colour || !depth) throw new Error(`No photograph was taken: ${error}`);

        mkdirSync(outputDirectory, { recursive: true });
        writeFileSync(new URL('colour.webp', outputDirectory), Buffer.from(colour, 'base64'));
        writeFileSync(new URL('depth.webp', outputDirectory), Buffer.from(depth, 'base64'));
    });
} finally {
    browser.kill();
    await server.close();
}
