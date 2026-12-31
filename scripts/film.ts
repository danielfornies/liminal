// Films one scene of the running game at a steady pace of its own clock, whatever the machine takes to draw it.
//   node film.ts <name> <query> "<actions>"
import { mkdirSync, writeFileSync } from 'node:fs';
import * as B from './browser.ts';

const [name, query, actions] = process.argv.slice(2);
const fps = 10;
mkdirSync(`film/${name}`, { recursive: true });
const size = { width: 854, height: 480 };
const chrome = await B.startBrowser();
const started = Date.now();
const seconds = () => Math.round((Date.now() - started) / 1000);
try {
    await B.inTab(size, async (tab) => {
        const ev = (x: string) => B.evaluate(tab, x).catch(() => null);
        await tab.send('Page.enable');
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ ${B.listening} }
            { let held = null; Object.defineProperty(document, 'pointerLockElement', { get: () => held });
              Element.prototype.requestPointerLock = function () { held = this; document.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve(); };
              document.exitPointerLock = () => { held = null; document.dispatchEvent(new Event('pointerlockchange')); };
              if (globalThis.GPUAdapter) { const ask = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...o) { const d = await ask.apply(this, o); globalThis.gpuDevice = d; return d; }; }
              const real = globalThis.requestAnimationFrame.bind(globalThis);
              let waiting = []; let at = 0; globalThis.gated = false;
              globalThis.requestAnimationFrame = (then) => { if (!globalThis.gated) return real((t) => { at = t; then(t); }); waiting.push(then); return 0; };
              globalThis.stepped = (ms) => { at += ms; const due = waiting; waiting = []; for (const then of due) then(at); return due.length; }; }` });
        await tab.send('Page.navigate', { url: `http://localhost:5173/?${query}` });
        const click = `(() => { if (!Number(document.body.dataset.frames)) return false; const b = [...document.querySelectorAll('button')].find((b) => b.offsetParent && !b.disabled && b.textContent.trim() === 'Enter'); const isIn = location.search.includes('view=') && !!document.querySelector('.title-screen.hidden'); if (b || isIn) { globalThis.gated = true; b?.click(); } return !!b || isIn; })()`;
        while (!(await ev(click))) { await B.sleep(500); if (seconds() > 1200) throw new Error(`never ready ${JSON.stringify(await ev('[...complaints]'))}`); }
        console.log('entered', seconds());
        await B.sleep(300);
        let taken = 0;
        const step = async (kept: boolean, patience = 0) => {
            await ev(`(async () => { stepped(${1000 / fps}); await globalThis.gpuDevice?.queue.onSubmittedWorkDone(); })()`);
            if (patience) await B.sleep(patience);
            if (!kept) return;
            const photograph = (await tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).result?.data;
            writeFileSync(`film/${name}/${String(taken++).padStart(4, '0')}.jpg`, Buffer.from(String(photograph), 'base64'));
        };
        const lids = () => ev(`(() => { const l = document.querySelector('.eyelids'); return l.classList.contains('hidden') ? 1 : Number(l.style.getPropertyValue('--openness') || 0); })()`);
        for (const action of actions.split(';')) {
            const [what, ...rest] = action.split(':');
            const [a, b] = rest.map(Number);
            if (what === 'dark') for (let n = 0; n < 900; n++) { await step(false, 120); if (Number(await lids()) > 0) break; }
            if (what === 'run') for (let n = 0; n < a * fps; n++) await step(true);
            if (what === 'skip') for (let n = 0; n < a * fps; n++) await step(false);
            if (what === 'turn' || what === 'pitch') {
                const each = Math.round((a * Math.PI) / 180 / 0.0022 / (b * fps));
                for (let n = 0; n < b * fps; n++) {
                    await ev(`document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: ${what === 'turn' ? each : 0}, movementY: ${what === 'pitch' ? -each : 0} }))`);
                    await step(true);
                }
            }
            if (what === 'walk' || what === 'stride') {
                await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }))`);
                for (let n = 0; n < a * fps; n++) await step(what === 'walk');
                await ev(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }))`);
            }
            console.log(action, seconds(), taken);
        }
        console.log(JSON.stringify(await ev('[...complaints]')), tab.refusals().slice(0, 3));
    });
} finally {
    chrome.kill();
}
