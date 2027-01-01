import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { evaluate, inTab, listening, screenshot, sleep, startBrowser, worldOpened } from './browser.ts';
// node scripts/_walk.ts name=query ... ; WALK_SERVERS "tag|url;tag|url", WALK_SECONDS
const servers = (process.env.WALK_SERVERS ?? '').split(';').map((each) => each.split('|'));
const seconds = Number(process.env.WALK_SECONDS ?? 120);
const size = { width: Number(process.env.WALK_WIDTH ?? 1600), height: Number(process.env.WALK_HEIGHT ?? 900) };
const piece = 20;
mkdirSync('pace', { recursive: true });
const install = `(() => {
  const app = globalThis.app, log = globalThis.walkLog = []; let now = {}; const stack = []; const big = globalThis.bigJobs = []; const card = globalThis.cardBy = {}; let lastDone = 0;
  const time = (owner, method, name) => { const was = owner?.[method]; if (!was) return 'no ' + name;
    owner[method] = function (...a) { const t = performance.now(); stack.push(name === 'tryOut' ? 'tryOut ' + a[0].map((m) => [m.material].flat().map((x) => x.name || x.type).join('+')).join(',') : name); try { return was.apply(this, a); } finally { stack.pop(); now[name] = (now[name] ?? 0) + performance.now() - t; } }; };
  const missing = [
    [app.selfWalk?.pilot, 'update', 'pilot'], [app.streamer, 'update', 'rooms'], [app.streamer, 'load', 'load'], [app.streamer, 'drawNow', 'drawNow'], [app.streamer, 'show', 'show'], [app.streamer, 'unload', 'unload'],
    [app.standIns, 'update', 'standIns'], [app.farWays, 'update', 'farWays'], [app.skyline, 'update', 'skyline'], [app.lightField, 'update', 'light'], [app.atmosphere, 'update', 'air'],
    [app.sheens, 'update', 'sheens'], [app.mirrors, 'update', 'mirrors'], [app.pointReach, 'update', 'pointReach'], [app.reflection, 'update', 'reflection'], [app.post, 'render', 'view'], [app.contactShadows, 'update', 'contact'], [app.contactShadows?.lampShadows ?? app.contactShadows?.far, 'update', 'lamps'],
    [app.shaders, 'compile', 'compile'], [app.shaders, 'drawOnly', 'tryOut'], [app, 'simulate', 'simulate'], [app, 'enterChunk', 'enterChunk'], [app, 'draw', 'draw'], [app.minimap, 'draw', 'minimap'], [app.hud, 'update', 'hud'],
    [app.library, 'prepare', 'prepare'], [app.physics, 'update', 'physics'], [app.audio, 'update', 'audio'],
  ].map((each) => time(...each)).filter(Boolean);
  const q = app.renderer.backend.device?.queue; if (q) { const was = q.submit; let labelled = new Map();
    q.submit = function (cb) { const label = stack.filter((n) => n !== 'simulate' && n !== 'draw').slice(-2).join('>') || 'outside'; was.call(this, cb); const s = performance.now();
      q.onSubmittedWorkDone().then(() => { const d = performance.now(); const busy = d - Math.max(s, lastDone); lastDone = d; const k = label.split(' ')[0]; card[k] = (card[k] ?? 0) + busy; if (busy > 70) big.push([Math.round(busy), label.slice(0, 120), Math.round(d)]); }); }; }
  const frame = app.frame; let last; let outside = {};
  app.frame = (ms) => { const began = performance.now(); const between = now; now = {}; frame(ms); const spent = performance.now() - began;
    const entry = { at: ms, began, gap: last === undefined ? 0 : ms - last, spent, waiting: app.waitingWork, parts: now, between, x: app.player.position.x, z: app.player.position.z, zone: app.zone, calls: app.renderer.info.render.drawCalls, triangles: app.renderer.info.render.triangles, steps: app.stepsInFrame, sharp: app.pace.sharpness };
    last = ms; now = {}; log.push(entry);
    const queue = app.renderer.backend.device?.queue; if (queue) { const s = performance.now(); queue.onSubmittedWorkDone().then(() => { entry.card = performance.now() - s; }); } };
  return JSON.stringify(missing);
})()`;
type Node = { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] };
type Profile = { nodes: Node[]; startTime: number; samples: number[]; timeDeltas: number[] };
const nameOf = ({ callFrame }: Node) => `${callFrame.functionName || 'anon'}:${callFrame.lineNumber}`;
const late = 1000 / 60 * 1.3;
const rows = ['| walk | version | frames | median | 95% | 99% | worst | late | longer than 50 ms | metres |', '| - | - | - | - | - | - | - | - | - | - |'];
const browser = await startBrowser();
try {
  for (const walk of process.argv.slice(2)) for (const [tag, server] of servers) {
    const at = walk.indexOf('='); const [name, query] = [walk.slice(0, at), walk.slice(at + 1)];
    await inTab(size, async (tab) => {
      await tab.send('Page.enable');
      await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ ${listening} }` });
      await tab.send('Page.navigate', { url: `${server}/?${query}&playthrough&pacing` });
      console.log(name, tag, 'open', await worldOpened(tab, 10, 300000));
      console.log('not timed', await evaluate(tab, install));
      for (let w = 0; w < 90 && Number(await evaluate(tab, 'walkLog.length ? Math.hypot(walkLog.at(-1).x - walkLog[0].x, walkLog.at(-1).z - walkLog[0].z) : 0')) < 2; w++) await sleep(1000);
      await tab.send('Profiler.enable'); await tab.send('Profiler.setSamplingInterval', { interval: 500 });
      const totals = new Map<string, number>(); const selfs = new Map<string, number>();
      const all: any[] = [];
      for (let done = 0; done < seconds; done += piece) {
        await evaluate(tab, 'walkLog.length = 0');
        await tab.send('Profiler.start');
        const mark = Number(await evaluate(tab, '(function paceMarker() { const s = performance.now(); while (performance.now() - s < 30); return s; })()'));
        await sleep(piece * 1000);
        const profile = (await tab.send('Profiler.stop')).result?.profile as Profile;
        const frames = JSON.parse(String(await evaluate(tab, 'JSON.stringify(walkLog)'))) as any[];
        const nodes = new Map(profile.nodes.map((node) => [node.id, node])); const parent = new Map<number, number>();
        for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id);
        let t = profile.startTime; const times = profile.timeDeltas.map((delta) => (t += delta));
        const marked = profile.samples.findIndex((id) => nodes.get(id)?.callFrame.functionName === 'paceMarker');
        const offset = mark - times[marked] / 1000;
        let i = 0;
        for (let f = 2; f < frames.length; f++) {
          const frame = frames[f]; frame.walk = done;
          if (frame.gap < late) continue;
          // What held this picture up ran since the last one began.
          const from = frames[f - 1].began; const to = frame.began;
          while (i < times.length && times[i] / 1000 + offset < from) i++;
          const own = new Map<string, number>(); const incl = new Map<string, number>();
          for (let k = i; k < times.length && times[k] / 1000 + offset < to; k++) {
            const length = (profile.timeDeltas[k + 1] ?? 500) / 1000; const seen = new Set<string>();
            const leaf = nodes.get(profile.samples[k]); if (!leaf) continue;
            own.set(nameOf(leaf), (own.get(nameOf(leaf)) ?? 0) + length);
            for (let id: number | undefined = leaf.id; id !== undefined; id = parent.get(id)) { const n = nameOf(nodes.get(id)!); if (!seen.has(n)) { seen.add(n); incl.set(n, (incl.get(n) ?? 0) + length); } }
          }
          for (const [n, v] of own) selfs.set(n, (selfs.get(n) ?? 0) + v);
          for (const [n, v] of incl) totals.set(n, (totals.get(n) ?? 0) + v);
          const top = (m: Map<string, number>, count: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, count).map(([n, v]) => `${n}=${v.toFixed(1)}`).join(' ');
          frame.own = top(own, 6); frame.incl = top(incl, 28);
        }
        all.push(...frames.slice(2));
      }
      console.log(`CARD ${name} ${tag}`, await evaluate(tab, 'JSON.stringify(Object.entries(cardBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + "=" + Math.round(v)))'));
      console.log(`BIG ${name} ${tag}`, await evaluate(tab, 'JSON.stringify(bigJobs.sort((a, b) => b[0] - a[0]).slice(0, 60))'));
      writeFileSync(`pace/${name}-${tag}.webp`, Buffer.from(await screenshot(tab), 'base64'));
      const gaps = all.map(({ gap }) => gap).sort((a, b) => a - b); const q = (share: number) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * share))].toFixed(1);
      let metres = 0; for (let f = 1; f < all.length; f++) metres += Math.min(1, Math.hypot(all[f].x - all[f - 1].x, all[f].z - all[f - 1].z));
      rows.push(`| ${name} | ${tag} | ${gaps.length} | ${q(0.5)} | ${q(0.95)} | ${q(0.99)} | ${q(1)} | ${gaps.filter((g) => g > late).length} | ${gaps.filter((g) => g > 50).length} | ${metres.toFixed(0)} |`);
      console.log(rows.at(-1));
      const list = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `   ${v.toFixed(0)} ms  ${k}`).join('\n');
      console.log(`OWN ${name} ${tag}\n${list(selfs, 45)}\nWITHIN ${name} ${tag}\n${list(totals, 110)}`);
      console.log('complaints', await evaluate(tab, 'JSON.stringify([...complaints].slice(0, 5))'), tab.refusals().slice(0, 3));
      const data = gzipSync(JSON.stringify(all)).toString('base64').match(/.{1,40000}/g) ?? [];
      for (const line of data) console.log(`FRAMES ${name}-${tag} ${line}`);
    }).catch((error) => console.log(name, tag, String(error?.stack ?? error)));
  }
} finally { browser.kill(); }
console.log(rows.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, rows.join('\n'));
process.stdout.write('\n', () => process.exit(0));
