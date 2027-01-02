import { writeFileSync } from 'node:fs';
import { evaluate, inTab, listening, sleep, startBrowser, worldOpened } from './browser.ts';
import { pacing } from './pace.ts';
const rooms: Record<string, [string, { width: number; height: number }]> = {
    statues: ['seed=7&archetype=sculptureHall&view=24,16.7,180,-7&quality=high', { width: 1920, height: 1080 }],
    street: ['seed=7&archetype=streetSweep&view=24,16.7,180,-7&quality=high', { width: 1920, height: 1080 }],
    woods: ['seed=7&archetype=snowySpruces&view=24,16.7,180,-7&quality=medium', { width: 1920, height: 1080 }],
    phone: ['seed=7&archetype=sculptureHall&view=24,16.7,180,-7&quality=low', { width: 1170, height: 2532 }],
};
const builds = { old: 5301, new: 5302 } as const;
const results: object[] = [];
await startBrowser();
for (const [room, [query, size]] of Object.entries(rooms))
    for (const build of ['old', 'new', 'new', 'old', 'old', 'new'] as const) {
        await inTab(size, async (tab) => {
            await tab.send('Page.enable');
            await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ ${listening} } ${pacing}` });
            await tab.send('Page.navigate', { url: `http://localhost:${builds[build]}/?${query}` });
            const ok = await worldOpened(tab, 60, 240_000);
            await sleep(12_000);
            await evaluate(tab, 'frameTimes.length = 0');
            await sleep(15_000);
            const seen = await evaluate(tab, `(() => { const t = frameTimes.toSorted((a, b) => a - b); const c = document.querySelector('canvas');
                return { frames: t.length, median: t[t.length >> 1], low: t[Math.floor(t.length * 0.1)], high: t[Math.floor(t.length * 0.9)], width: c.width, height: c.height, complaints: [...complaints] }; })()`);
            results.push({ room, build, ok, ...(seen as object) });
            console.log(JSON.stringify(results.at(-1)));
        }).catch((error) => results.push({ room, build, error: String(error) }));
        writeFileSync('race.json', JSON.stringify(results, null, 1));
    }
process.exit(0);
