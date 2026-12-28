/**
 * Draws the icons the game has as an app: the W of its title as the same broken neon sign (`src/ui/neon.ts`), alone in
 * the dark. Needs Google Chrome:
 *
 *     node scripts/icons/draw.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, createServerModuleRunner } from 'vite';
import { evaluate, inTab, startBrowser, type Tab } from '../browser.ts';

const root = decodeURIComponent(new URL('../../', import.meta.url).pathname);
const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
});
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
const { neonMarkup } = await runner.import('/src/ui/neon.ts');
await runner.close();
await server.close();

const outputDirectory = new URL('../../public/icons/', import.meta.url);
const style = readFileSync(new URL('../../src/ui/neon.css', import.meta.url), 'utf8');
/** Pixels a side of the page the letter is drawn on; the smaller icons are the same page, drawn smaller. */
const side = 512;

/** Each icon's own side in pixels, and how tall its letter stands, as a share of the page. */
const icons = {
    'icon-192': { pixels: 192, letter: 0.56 },
    'icon-512': { pixels: 512, letter: 0.56 },
    'apple-touch-icon': { pixels: 180, letter: 0.52 },
    // Android cuts it to a shape of its own, and keeps for certain only a circle four fifths as wide.
    'maskable-512': { pixels: 512, letter: 0.44 },
};

/** The page of one icon. Its tubes are drawn heavier than on the cards, to be made out on a home screen. */
const pageOf = (letter: number): string => `<!doctype html>
<style>
    ${style}
    body {
        margin: 0;
        height: ${side}px;
        display: grid;
        place-items: center;
        overflow: hidden;
        background:
            radial-gradient(circle at 50% 46%, rgba(255, 170, 130, 0.17), transparent 58%),
            radial-gradient(circle at 78% 86%, rgba(178, 164, 232, 0.15), transparent 50%),
            #0b1011;
    }
    .neon { font-size: ${letter * side}px; }
    .neon, .neon .word { mask-image: none; }
    .neon, .neon * { animation: none !important; }
    .neon .outer .glass { stroke-width: 8; }
    .neon .outer .gas { stroke-width: 3.6; }
    .neon .inner .glass { stroke-width: 5.6; }
    .neon .inner .gas { stroke-width: 2.2; }
</style>
<div class="neon">${neonMarkup([['W']], 'broken')}</div>`;

const draw = async (tab: Tab, name: string, { pixels, letter }: { pixels: number; letter: number }): Promise<void> => {
    await evaluate(tab, `document.open(); document.write(${JSON.stringify(pageOf(letter))}); document.close()`);
    const drawn = await tab.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: side, height: side, scale: pixels / side },
    });
    writeFileSync(new URL(`${name}.png`, outputDirectory), Buffer.from(String(drawn.result?.data), 'base64'));
};

mkdirSync(outputDirectory, { recursive: true });
const browser = await startBrowser();
try {
    await inTab({ width: side, height: side }, async (tab) => {
        for (const [name, icon] of Object.entries(icons)) await draw(tab, name, icon);
    });
} finally {
    browser.kill();
}
