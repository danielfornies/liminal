export const pacing = `{
  const ask = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...o) { const d = await ask.apply(this, o); globalThis.card = d; return d; };
  const raf = requestAnimationFrame.bind(globalThis);
  globalThis.frameTimes = [];
  let waiting = [], busy = false;
  const go = () => raf((t) => {
    const now = waiting; waiting = []; busy = true;
    const from = performance.now();
    for (const f of now) f(t);
    const done = () => { globalThis.frameTimes.push(performance.now() - from); busy = false; if (waiting.length) go(); };
    if (globalThis.card) globalThis.card.queue.onSubmittedWorkDone().then(done, done); else done();
  });
  globalThis.requestAnimationFrame = (f) => { waiting.push(f); if (!busy && waiting.length === 1) go(); return 1; };
}`;
