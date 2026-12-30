/**
 * Draws the icons the game has as an app and in a browser's tab: the W of its title, half of it in focus, before the
 * light between two lids. Needs Google Chrome:
 *
 *     node scripts/icons/draw.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { evaluate, inTab, sleep, startBrowser, type Tab } from '../browser.ts';

const outputDirectory = new URL('../../public/icons/', import.meta.url);
const typeface = readFileSync(new URL('../../src/ui/fonts/spectral-300.woff2', import.meta.url), 'base64');
/** Pixels a side of the page the letter is drawn on; the smaller icons are the same page, drawn smaller. */
const side = 512;

/**
 * An icon's own side in pixels, how tall its type is and how much heavier its strokes, as shares of the page, and
 * whether it is `soft`, half of it out of focus. A soft one fills its square, since a phone cuts it to shape.
 */
type Icon = { pixels: number; type: number; weight: number; soft: boolean };

const icons: Record<string, Icon> = {
    'icon-192': { pixels: 192, type: 0.72, weight: 0.01, soft: true },
    'icon-512': { pixels: 512, type: 0.72, weight: 0.008, soft: true },
    'apple-touch-icon': { pixels: 180, type: 0.7, weight: 0.01, soft: true },
    // Android cuts it to a shape of its own, and keeps for certain only a circle four fifths as wide.
    'maskable-512': { pixels: 512, type: 0.6, weight: 0.008, soft: true },
    // A tab shows it 16 pixels wide, where anything out of focus is only a smudge.
    favicon: { pixels: 64, type: 0.92, weight: 0.034, soft: false },
};

const letter = (className: string): string => `<div class="letter ${className}">W</div>`;

const pageOf = ({ type, weight, soft }: Icon): string => `<!doctype html>
<style>
    @font-face {
        font-family: 'Spectral';
        src: url(data:font/woff2;base64,${typeface});
    }
    body { margin: 0; }
    .ground {
        position: relative;
        height: ${side}px;
        overflow: hidden;
        border-radius: ${soft ? 0 : side * 0.2}px;
        background: radial-gradient(ellipse 95% 46%, #8d8076, #5c3a2f 46%, #2a0d08 74%, #0b0605);
    }
    .letter {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        /* A capital stands above the middle of its line. */
        translate: 0 ${type * side * 0.035}px;
        font: 300 ${type * side}px / 1 'Spectral';
        color: #f7f1e6;
        -webkit-text-stroke: ${weight * side}px #f7f1e6;
    }
    .near { mask-image: linear-gradient(100deg, #000 42%, transparent 62%); }
    .far {
        filter: blur(${type * side * 0.036}px);
        mask-image: linear-gradient(100deg, transparent 40%, #000 60%);
    }
</style>
<div class="ground">${soft ? letter('near') + letter('far') : letter('')}</div>`;

const draw = async (tab: Tab, name: string, icon: Icon): Promise<void> => {
    await evaluate(tab, `document.open(); document.write(${JSON.stringify(pageOf(icon))}); document.close()`);
    await evaluate(tab, `document.fonts.load("300 1em 'Spectral'").then(() => true)`);
    await sleep(200);
    const drawn = await tab.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: side, height: side, scale: icon.pixels / side },
    });
    writeFileSync(new URL(`${name}.png`, outputDirectory), Buffer.from(String(drawn.result?.data), 'base64'));
};

mkdirSync(outputDirectory, { recursive: true });
const browser = await startBrowser();
try {
    await inTab({ width: side, height: side }, async (tab) => {
        await tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
        for (const [name, icon] of Object.entries(icons)) await draw(tab, name, icon);
    });
} finally {
    browser.kill();
}
