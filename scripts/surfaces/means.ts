/**
 * Bakes every texture and writes the mean colour of each to `src/materials/meanColors.ts`, which is all that a place seen from
 * far off is drawn with. Run it again after adding a texture recipe or changing the colours of one. It takes a few minutes the
 * first time, and seconds where nothing changed since. Needs Google Chrome:
 *
 *     pnpm surfaces:means
 */
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { evaluate, inTab, sleep, startBrowser } from '../browser.ts';

const output = new URL('../../src/materials/meanColors.ts', import.meta.url);
const timeoutMilliseconds = 1_800_000;
const port = 5292;

/** What the page has to tell so far. */
type Baking = { done: number; of: number; means?: Record<string, string>; error?: string };

const baking = `(() => {
    globalThis.baking = { done: 0, of: 0 };
    import('/scripts/surfaces/inPage.ts')
        .then((page) => page.bakeMeans((done, of) => Object.assign(baking, { done, of })))
        .then((means) => Object.assign(baking, { means }))
        .catch((error) => Object.assign(baking, { error: String(error?.stack ?? error) }));
})()`;

const fileOf = (means: Record<string, string>): string => `import type { MaterialKey } from './materialCatalog';

/**
 * The mean colour of each texture, as an sRGB hex, by the first material of its recipe: what places too far off for their
 * textures to matter are drawn in, before those are baked. \`pnpm surfaces:means\` writes it.
 */
export const meanColors: Partial<Record<MaterialKey, string>> = {
${Object.entries(means)
    .map(([key, hex]) => `    ${key}: '${hex}',`)
    .join('\n')}
};
`;

const server = await createServer({ server: { port, strictPort: true, hmr: false } });
await server.listen();
const browser = await startBrowser();
try {
    await inTab({ width: 320, height: 240 }, async (tab) => {
        // Any small file of the game's own will do: the page itself would open a dream beside the bakes.
        await tab.send('Page.navigate', { url: `http://localhost:${port}/manifest.webmanifest` });
        await sleep(1000);
        await evaluate(tab, baking);
        const started = Date.now();
        for (let told = 0; ; await sleep(2000)) {
            const { done, of, means, error } = (await evaluate(tab, 'baking')) as Baking;
            if (error) throw new Error(error);
            if (means) {
                writeFileSync(output, fileOf(means));
                console.log(`${of} colours written`);
                return;
            }
            if (Date.now() - started > timeoutMilliseconds) throw new Error('The textures were never baked');
            if (done - told < 50) continue;

            told = done;
            console.log(`${done} of ${of}`);
        }
    });
} finally {
    browser.kill();
    await server.close();
}
