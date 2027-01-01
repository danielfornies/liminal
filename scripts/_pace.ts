import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { evaluate, inTab, listening, picturesPerSecond, screenshot, startBrowser, worldOpened } from './browser.ts';
// node scripts/_pace.ts name=url-query ... ; variants from PACE_VARIANTS "tag|server|extra;..."
const variants = (process.env.PACE_VARIANTS ?? '').split(';').map((v) => v.split('|'));
const rounds = Number(process.env.PACE_ROUNDS ?? 2);
mkdirSync('pace', { recursive: true });
const rows: string[] = [`| place | ${variants.map(([tag]) => tag).join(' | ')} |`, `| --- |${variants.map(() => ' --- |').join('')}`];
const browser = await startBrowser();
try {
    for (const place of process.argv.slice(2)) {
        const at = place.indexOf('='); const [name, query] = [place.slice(0, at), place.slice(at + 1)];
        const rates = new Map<string, number[]>();
        for (let round = 0; round < rounds; round++)
            for (const [tag, server, extra] of variants) {
                await inTab({ width: 1600, height: 900 }, async (tab) => {
                    await tab.send('Page.enable');
                    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ ${listening} }` });
                    await tab.send('Page.navigate', { url: `${server}/?${query}${extra ? `&${extra}` : ''}` });
                    const opened = Date.now();
                    const ok = await worldOpened(tab, 60, 240000);
                    await new Promise((r) => setTimeout(r, 6000));
                    const rate = await picturesPerSecond(tab);
                    rates.set(tag, [...(rates.get(tag) ?? []), rate]);
                    const info = await evaluate(tab, `JSON.stringify({ w: document.querySelector('canvas')?.width, gpu: !!navigator.gpu, c: [...complaints].slice(0, 2) })`);
                    console.log(name, tag, ok, `${(Date.now() - opened) / 1000 | 0}s`, rate.toFixed(1), info, tab.refusals().slice(0, 2));
                    if (round === 0) writeFileSync(`pace/${name}-${tag}.webp`, Buffer.from(await screenshot(tab), 'base64'));
                }).catch((error) => console.log(name, tag, String(error)));
            }
        rows.push(`| ${name} | ${variants.map(([tag]) => (rates.get(tag) ?? []).map((rate) => `${(1000 / rate).toFixed(2)} ms`).join(', ')).join(' | ')} |`);
    }
} finally { browser.kill(); }
console.log(rows.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, rows.join('\n'));
