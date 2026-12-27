/** Loads a saved world at given places, timing each piece of work handed to the graphics card. */
import { readFileSync } from 'node:fs';
import { evaluate, inTab, listening, sleep, startBrowser } from '../browser.ts';

const watching = `
(() => {
    const start = performance.now();
    const now = () => Math.round(performance.now() - start);
    const log = (globalThis.gpuLog = { submits: 0, busy: 0, slow: [], open: new Map(), pipelines: 0, syncPipelines: 0, freshTotal: 0, events: [], lost: null, last: 0 });
    const info = new WeakMap();
    const wrap = (type, name, make) => { const old = type.prototype[name]; type.prototype[name] = make(old); };
    wrap(GPUDevice, 'createCommandEncoder', (old) => function (d) { const e = old.call(this, d); info.set(e, []); return e; });
    const pass = (kind) => (old) => function (d) {
        const p = old.call(this, d);
        const t = kind === 'r' ? (d.colorAttachments?.length ?? 0) + (d.depthStencilAttachment ? 'd' : '') : '';
        const view = kind === 'r' ? info.get(d.colorAttachments?.[0]?.view ?? d.depthStencilAttachment?.view) : '';
        const record = { kind: kind + t, label: (d?.label ?? '') + '[' + (view ?? '?') + ']', draws: 0, vertices: 0, groups: 0, fresh: [], used: new Set() };
        info.get(this)?.push(record); info.set(p, record); return p;
    };
    wrap(GPUCommandEncoder, 'beginRenderPass', pass('r'));
    wrap(GPUCommandEncoder, 'beginComputePass', pass('c'));
    for (const type of [GPURenderPassEncoder])
        for (const name of ['draw', 'drawIndexed'])
            wrap(type, name, (old) => function (count, instances = 1, ...rest) { const r = info.get(this); if (r) { r.draws++; r.vertices += count * instances; } return old.call(this, count, instances, ...rest); });
    wrap(GPUComputePassEncoder, 'dispatchWorkgroups', (old) => function (x, y = 1, z = 1) { const r = info.get(this); if (r) r.groups += x * y * z; return old.call(this, x, y, z); });
    wrap(GPUTexture, 'createView', (old) => function (d) { const v = old.call(this, d); info.set(v, this.width + 'x' + this.height + (this.sampleCount > 1 ? 'x' + this.sampleCount : '') + ' ' + this.format); return v; });
    const seen = new WeakSet();
    const name = (d) => String(d.label ?? '').replace('renderPipeline_', '').slice(0, 40);
    const made = new WeakMap();
    for (const type of [GPURenderPassEncoder, GPUComputePassEncoder])
        wrap(type, 'setPipeline', (old) => function (pipeline) {
            const r = info.get(this);
            if (r) { r.used.add(pipeline); if (!seen.has(pipeline)) { seen.add(pipeline); r.fresh.push(made.get(pipeline) ?? '?'); } }
            return old.call(this, pipeline);
        });
    wrap(GPUCommandEncoder, 'finish', (old) => function (d) { const b = old.call(this, d); info.set(b, info.get(this)); return b; });
    wrap(GPUDevice, 'createRenderPipelineAsync', (old) => function (d) { log.pipelines++; const from = now(); return old.call(this, d).then((p) => { made.set(p, 'a' + (now() - from) + ':' + name(d)); return p; }); });
    wrap(GPUDevice, 'createRenderPipeline', (old) => function (d) { log.syncPipelines++; const p = old.call(this, d); made.set(p, 's:' + name(d)); return p; });
    wrap(GPUQueue, 'submit', (old) => function (buffers) {
        const list = [...buffers];
        const passes = list.flatMap((b) => info.get(b) ?? []);
        const id = log.submits++;
        const at = now();
        const what = passes.map((p) => p.kind + ':' + p.label + ' ' + (p.used.size ? 'used ' + p.used.size + ' fresh ' + p.fresh.length + ' (' + p.fresh.filter((f) => f[0] === 's').length + ' sync) ' : '') + (p.draws ? p.draws + 'd/' + Math.round(p.vertices / 3000) + 'kt' : p.groups ? p.groups + 'g' : '')).join(' | ');
        log.open.set(id, { id, at, what, frame: Number(document.body?.dataset.frames ?? 0) });
        old.call(this, list);
        this.onSubmittedWorkDone().then(() => {
            const done = now();
            const took = done - Math.max(at, log.last);
            log.last = done; log.busy += took;
            const entry = { ...log.open.get(id), fresh: passes.flatMap((p) => p.fresh).slice(0, 40) }; log.open.delete(id);
            log.freshTotal += entry.fresh.length;
            if (took >= 60 && (took >= 400 || entry)) { log.slow.push({ ...entry, took, queued: done - at }); log.slow.sort((a, b) => b.took - a.took); log.slow.length = Math.min(log.slow.length, 24); }
        }, () => {});
    });
    wrap(GPUAdapter, 'requestDevice', (old) => async function (d) {
        const device = await old.call(this, d);
        log.events.push(now() + ' device ' + JSON.stringify({ vendor: this.info?.vendor, arch: this.info?.architecture, desc: this.info?.description }));
        device.lost.then(({ message }) => { log.lost = { at: now(), message: message.slice(0, 200), open: [...log.open.values()].slice(0, 12), openCount: log.open.size }; });
        return device;
    });
    globalThis.readGpu = () => ({ at: now(), submits: log.submits, busy: log.busy, pipelines: log.pipelines, syncPipelines: log.syncPipelines, frames: Number(document.body?.dataset.frames ?? 0), queue: log.open.size, lost: log.lost, slow: log.slow, events: log.events, triangles: document.body?.dataset.triangles });
})();`;

const places: Record<string, { position: number[]; yaw: number }> = {
    crownWalk: { position: [-90, 0, -304.6], yaw: Math.PI / 4 },
    cornAirliner: { position: [-202.3, 0, -537], yaw: -0.8 },
    spiralHall: { position: [-12.7, 0, -512.4], yaw: 0.42 },
    cherryStream: { position: [-99.1, 0, -393.6], yaw: Math.PI / 4 },
};

const saveOf = (seed: number) => JSON.parse(readFileSync(new URL(`dream${seed}.json`, import.meta.url), 'utf8'));
const cases = (process.env.CASES ?? 'crownWalk').split(',');
for (const each of cases) {
    const [place, query = ''] = each.split('?');
    const seed = place.startsWith('spiral') ? 2222 : 3333;
    const save = saveOf(seed);
    const browser = await startBrowser();
    try {
        await inTab({ width: 960, height: 540 }, async (tab) => {
            const dream = JSON.stringify({ ...save, player: { ...save.player, ...places[place] } });
            await tab.send('Page.enable');
            await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `${listening} globalThis.walkedSoFar = ${JSON.stringify(dream)}; ${watching}` });
            await tab.send('Page.navigate', { url: `${process.env.SERVER ?? "http://localhost:5173"}/?seed=${seed}&preset=drift&playthrough=2${query.includes("quality") ? "" : "&quality=low"}${query && `&${query}`}` });
            type Read = { at: number; frames: number; lost: unknown; slow: unknown[]; queue: number } & Record<string, unknown>;
            let last: Read | undefined;
            const began = Date.now();
            let ready = 0;
            let printed = 0;
            while (Date.now() - began < 300_000) {
                await sleep(1000);
                const read = (await evaluate(tab, 'readGpu()').catch(() => undefined)) as Read | undefined;
                if (!read) continue;
                last = read;
                if (read.frames > 0 && !ready) ready = Date.now();
                if (Date.now() - printed > 10_000) { printed = Date.now(); const { slow, events, ...rest } = read; console.log('  .', JSON.stringify(rest).slice(0, 260)); }
                await evaluate(tab, 'globalThis.playthrough?.due() && playthrough.goOn()').catch(() => undefined);
                if (read.lost || (ready && Date.now() - ready > Number(process.env.STAY ?? 60_000))) break;
            }
            const { slow = [], lost, ...rest } = last ?? {};
            console.log(`CASE ${each}: ${lost ? 'LOST' : 'ok'} ${JSON.stringify(rest)}`);
            if (lost) console.log('LOST', JSON.stringify(lost, null, 1).slice(0, 5000));
            for (const entry of slow as { took: number }[]) console.log('SLOW', JSON.stringify(entry).slice(0, 1500));
            console.log('COMPLAINTS', JSON.stringify(await evaluate(tab, '[...complaints]').catch(() => [])).slice(0, 800));
        });
    } finally {
        browser.kill();
        await sleep(1500);
    }
}
