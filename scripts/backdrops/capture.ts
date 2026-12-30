/**
 * Photographs the views the title card half remembers behind a dream not yet begun, into `src/ui/backdrops/`. Needs
 * Google Chrome, and a dev server (`pnpm develop`):
 *
 *     node scripts/backdrops/capture.ts [name …]
 *
 * It takes every view, or only those named. The card shows whatever is in the folder, out of focus, so a view wants
 * large shapes and one strong light. A picture that leaves this list is deleted by hand.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { inTab, screenshot, sleep, startBrowser, type Tab, worldOpened } from '../browser.ts';

const folder = new URL('../../src/ui/backdrops/', import.meta.url);
const server = 'http://localhost:5173';
const size = { width: 960, height: 540 };
/** Frames drawn before the photograph is taken, so the light has settled. */
const settleFrames = 8;
const patienceMilliseconds = 420_000;

/** Each view by its name, as the query of a URL that opens it. */
const views: Record<string, string> = {
    wave: 'seed=11&zone=sea&wave=1&mood=melancholy&hour=dusk&view=40,24,180,17,2',
    megastructure: 'seed=7&zone=megastructure&view=24,24,45,48',
    hotel: 'seed=7&archetype=wellOfDoors&view=24,17.5,180,48',
    basilica: 'seed=7&archetype=basilicaNave&view=24,17,180,35',
    stoppedSun: 'seed=7&archetype=stoppedSun&view=24,16.7,180,2',
    metro: 'seed=7&archetype=metroTunnel&view=16.7,24,-90,-3',
    ruinedNave: 'seed=7&archetype=ruinedNave&view=24,16.7,180,14',
    fallenWays: 'seed=7&archetype=fallenGate&view=24,16.7,180,8',
};

const photograph = async (tab: Tab, name: string): Promise<void> => {
    await tab.send('Page.navigate', { url: `${server}/?${views[name]}&quality=low&blur=off&drawing=webgl` });
    if (!(await worldOpened(tab, settleFrames, patienceMilliseconds))) throw new Error(`${name} did not open`);

    await sleep(1000);
    writeFileSync(new URL(`${name}.webp`, folder), Buffer.from(await screenshot(tab), 'base64'));
    console.log(name);
};

const main = async () => {
    const asked = process.argv.slice(2);
    const unknown = asked.filter((name) => !(name in views));
    if (unknown.length) throw new Error(`No view is called ${unknown.join(', ')}`);

    mkdirSync(folder, { recursive: true });
    const browser = await startBrowser();
    try {
        for (const name of asked.length ? asked : Object.keys(views)) await inTab(size, (tab) => photograph(tab, name));
    } finally {
        browser.kill();
    }
};

await main();
