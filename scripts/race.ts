import { mkdirSync, writeFileSync } from 'node:fs';
import { evaluate, inTab, listening, screenshot, sleep, startBrowser, worldOpened } from './browser.ts';

const [place, query] = process.argv.slice(2);
const servers = { old: 5181, new: 5182, real: 5183 } as const;
type Build = keyof typeof servers;
const size = { width: 1920, height: 1080 };
mkdirSync('race', { recursive: true });
const hook = `
const request = GPUAdapter.prototype.requestDevice;
GPUAdapter.prototype.requestDevice = async function (...a) { const d = await request.apply(this, a); globalThis.device = d; globalThis.card = [this.info.vendor, this.info.architecture, this.info.description, this.limits.maxSampledTexturesPerShaderStage].join(' '); return d; };
globalThis.stamps = []; globalThis.isTiming = false;
const raf = requestAnimationFrame.bind(globalThis);
let last = 0;
globalThis.requestAnimationFrame = (draw) => raf(async (now) => {
    if (!globalThis.isTiming) { last = 0; return draw(now); }
    await device.queue.onSubmittedWorkDone();
    const at = performance.now(); if (last) stamps.push([at - last, 0]); last = at;
    draw(at); if (stamps.length) stamps.at(-1)[1] = performance.now() - at;
});
let s = 1; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };`;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? Number.NaN;
const rows: object[] = [];
const browser = await startBrowser();
try {
    for (const quality of ['high'])
        for (const [turn, build] of (['old', 'new', 'real', 'real', 'new', 'old', 'old', 'new', 'real'] as Build[]).entries()) {
            const row = await inTab(size, async (tab) => {
                await tab.send('Page.enable');
                await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{${listening}}{${hook}}` });
                await tab.send('Page.navigate', { url: `http://localhost:${servers[build]}/?${query}&quality=${quality}&resolution=1080p` });
                const started = Date.now();
                const opened = await worldOpened(tab, 60, 420_000);
                const seconds = Math.round((Date.now() - started) / 1000);
                await sleep(25_000);
                await evaluate(tab, 'globalThis.isTiming = true');
                for (let i = 0; i < 90 && Number(await evaluate(tab, 'stamps.length').catch(() => 0)) < 900; i++) await sleep(1000);
                const { stamps, ...rest } = (await evaluate(tab, `(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { stamps, card, canvas: c.width + 'x' + c.height, complaints: [...complaints].slice(0, 3) }; })()`)) as { stamps: [number, number][] };
                await evaluate(tab, 'globalThis.isTiming = false');
                if (turn < 3) { await sleep(1000); writeFileSync(`race/${place}-${quality}-${build}.webp`, Buffer.from(await screenshot(tab), 'base64')); }
                const half = stamps.slice(stamps.length >> 2);
                return { place, quality, build, turn, opened, seconds, frames: stamps.length, ms: +median(half.map(([ms]) => ms)).toFixed(2), mean: +(half.reduce((sum, [ms]) => sum + ms, 0) / half.length).toFixed(2), cpu: +median(half.map(([, ms]) => ms)).toFixed(2), ...rest, refusals: tab.refusals().slice(0, 2) };
            }).catch((error: unknown) => ({ place, quality, build, turn, error: String(error) }));
            rows.push(row);
            console.log(JSON.stringify(row));
            writeFileSync(`race/${place}.json`, JSON.stringify(rows, null, 1));
        }
} finally { browser.kill(); }
