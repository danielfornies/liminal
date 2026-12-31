/**
 * Drives headless Google Chrome over its DevTools protocol, for the scripts that photograph the running game.
 * `CHROME_PATH` names a Chrome elsewhere than a Mac or Windows keeps it, and `CHROME_FLAGS` adds flags, parted by spaces.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const usualPath =
    process.platform === 'win32'
        ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
        : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chromePath = process.env.CHROME_PATH || usualPath;
export const debuggingPort = 9333;

type Size = { width: number; height: number };

export const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** How long the browser may take to answer one request before it counts as hung. */
const replyTimeoutMilliseconds = 30_000;

type Reply = { result?: Record<string, unknown> };

/** Waits for a browser just started to take requests, which on a busy machine takes several seconds. */
export const browserReady = async (): Promise<void> => {
    for (const started = Date.now(); Date.now() - started < replyTimeoutMilliseconds; await sleep(500)) {
        const answered = await fetch(`http://127.0.0.1:${debuggingPort}/json/version`).then(
            (response) => response.ok,
            () => false,
        );
        if (answered) return;
    }
    throw new Error('The browser did not start');
};

/**
 * One tab of the browser, driven over the DevTools protocol. Each room has a tab of its own, closed after,
 * since a page loaded room after room in one tab runs out of memory baking textures.
 */
export type Tab = {
    send: (method: string, parameters?: object) => Promise<Reply>;
    /**
     * What the browser itself had against the page's drawing so far, such as a shader that WebGPU refused, which the
     * page never hears of.
     */
    refusals: () => string[];
    closed: () => boolean;
    close: () => Promise<void>;
};

/**
 * What the browser says of drawing that is no refusal: what draws slowly, that Windows chooses the graphics card itself,
 * and that there is no card for WebGPU, where the game draws with WebGL.
 */
const mereAdvice = /performance|powerPreference|No available adapters/i;

type Target = { id: string; type: string; webSocketDebuggerUrl: string };

const openTab = async (size: Size): Promise<Tab> => {
    const target: Target = await (
        await fetch(`http://127.0.0.1:${debuggingPort}/json/new?about:blank`, { method: 'PUT' })
    ).json();
    const tab = await attached(target);
    await tab.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
    return tab;
};

/** The page a program such as the desktop version shows in its own window, once there is one. */
export const pageShown = async (): Promise<Tab> => {
    for (const started = Date.now(); Date.now() - started < replyTimeoutMilliseconds; await sleep(500)) {
        const targets: Target[] = await (await fetch(`http://127.0.0.1:${debuggingPort}/json/list`)).json();
        const page = targets.find(({ type }) => type === 'page');
        if (page) return attached(page);
    }
    throw new Error('The program shows no page');
};

const attached = async (target: Target): Promise<Tab> => {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve) => socket.addEventListener('open', resolve));
    const waiting = new Map<number, { resolve: (reply: Reply) => void; reject: (error: Error) => void }>();
    const refusals = new Set<string>();
    socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data));
        const entry = message.method === 'Log.entryAdded' ? message.params.entry : undefined;
        if (entry?.source === 'rendering' && !mereAdvice.test(entry.text)) refusals.add(entry.text);
        waiting.get(message.id)?.resolve(message);
        waiting.delete(message.id);
    });
    socket.addEventListener('close', () => {
        for (const { reject } of waiting.values()) reject(new Error('The tab closed'));
        waiting.clear();
    });
    let nextId = 1;
    const send: Tab['send'] = (method, parameters = {}) =>
        new Promise((resolve, reject) => {
            if (socket.readyState !== WebSocket.OPEN) return reject(new Error('The tab closed'));

            const id = nextId++;
            const timer = setTimeout(() => {
                waiting.delete(id);
                reject(new Error(`${method} got no answer`));
            }, replyTimeoutMilliseconds);
            const settle =
                <T>(then: (value: T) => void) =>
                (value: T) => {
                    clearTimeout(timer);
                    then(value);
                };
            waiting.set(id, { resolve: settle(resolve), reject: settle(reject) });
            socket.send(JSON.stringify({ id, method, params: parameters }));
        });
    await send('Log.enable');
    const close = async () => {
        socket.close();
        await fetch(`http://127.0.0.1:${debuggingPort}/json/close/${target.id}`).catch(() => undefined);
    };
    return { send, refusals: () => [...refusals], closed: () => socket.readyState !== WebSocket.OPEN, close };
};

/** Runs one piece of work in a tab of its own, `size` pixels large. */
export const inTab = async <T>(size: Size, work: (tab: Tab) => Promise<T>): Promise<T> => {
    const tab = await openTab(size);
    try {
        return await work(tab);
    } finally {
        await tab.close();
    }
};

export const screenshot = async (tab: Tab, format: 'webp' | 'png' = 'webp'): Promise<string> =>
    String(
        (await tab.send('Page.captureScreenshot', format === 'webp' ? { format, quality: 72 } : { format })).result
            ?.data,
    );

export type Measure = { brightness: number; contrast: number };

/**
 * The mean brightness of a photograph, from 0 to 1, and the spread of its brightness over that mean, which
 * brightening leaves as it is. The page itself decodes the photograph to measure it.
 */
export const measure = async (tab: Tab, photograph: string): Promise<Measure> => {
    const measured = await evaluate(
        tab,
        `(async () => {
            const blob = await (await fetch('data:image/${photograph.startsWith('iVBOR') ? 'png' : 'webp'};base64,${photograph}')).blob();
            const canvas = new OffscreenCanvas(96, 54);
            const context = canvas.getContext('2d');
            context.drawImage(await createImageBitmap(blob), 0, 0, 96, 54);
            const pixels = context.getImageData(0, 0, 96, 54).data;
            let sum = 0, squares = 0;
            for (let i = 0; i < pixels.length; i += 4) {
                const luma = (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
                sum += luma;
                squares += luma * luma;
            }
            const count = pixels.length / 4;
            const mean = sum / count;
            return { brightness: mean, contrast: Math.sqrt(Math.max(0, squares / count - mean * mean)) / Math.max(mean, 0.005) };
        })()`,
    );
    const { brightness = 1, contrast = 1 } = (measured ?? {}) as Partial<Measure>;
    return { brightness, contrast };
};

export const evaluate = async (tab: Tab, expression: string): Promise<unknown> => {
    const reply = await tab.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return (reply.result?.result as { value?: unknown } | undefined)?.value;
};

/**
 * For a page to run before its own code: keeps what the page complains of, each complaint once, and whether it lost the
 * graphics card, after which it draws nothing.
 */
export const listening = `
    globalThis.complaints = new Set();
    globalThis.hasLostView = false;
    addEventListener('webglcontextlost', () => (globalThis.hasLostView = true), true);
    addEventListener('error', ({ message }) => message && complaints.add(message));
    addEventListener('unhandledrejection', ({ reason }) => complaints.add(String(reason)));
    const { error } = console;
    console.error = (...said) => { complaints.add(said.map(String).join(' ').slice(0, 300)); error(...said); };
`;

/** Whether the title card has faded, which it does only once the world behind it is built. */
const titleGone = `document.querySelector('.title-screen:not(.end-screen)')?.classList.contains('hidden') ?? true`;

/**
 * Waits until the world a tab was sent to is built and `settleFrames` frames of it are drawn, so its light has settled.
 * Returns whether that took no longer than `patienceMilliseconds`.
 */
export const worldOpened = async (tab: Tab, settleFrames: number, patienceMilliseconds: number): Promise<boolean> => {
    const started = Date.now();
    const isWaiting = () => Date.now() - started < patienceMilliseconds && !tab.closed();
    let frames = 0;
    while (frames < settleFrames && isWaiting()) {
        await sleep(500);
        // A page busy building its world may not answer at once; it is asked again.
        const drawn = await evaluate(tab, 'Number(document.body?.dataset.frames ?? 0)').catch(() => 0);
        frames = Number(drawn ?? 0);
    }
    // The title can fade after the first frames.
    while (isWaiting() && !(await evaluate(tab, titleGone).catch(() => false))) await sleep(500);
    return isWaiting();
};

/** How many pictures of the world a tab draws in a second, over ten. */
export const picturesPerSecond = async (tab: Tab): Promise<number> => {
    const drawn = async () =>
        (await evaluate(tab, '[Number(document.body.dataset.frames), performance.now()]')) as [number, number];
    const [frames, at] = await drawn();
    await sleep(10_000);
    const [laterFrames, later] = await drawn();
    return ((laterFrames - frames) * 1000) / (later - at);
};

/** Starts the browser, ready to open tabs. Whoever starts it kills it. */
export const startBrowser = async (): Promise<ChildProcess> => {
    const chrome = spawn(
        chromePath,
        [
            '--headless=new',
            `--remote-debugging-port=${debuggingPort}`,
            `--user-data-dir=${join(tmpdir(), 'liminal-thumbnails-chrome')}`,
            '--hide-scrollbars',
            // Every tab draws as if it were the one in front, so they can photograph side by side.
            '--disable-background-timer-throttling',
            '--disable-renderer-backgrounding',
            '--disable-backgrounding-occluded-windows',
            '--mute-audio',
            ...(process.env.CHROME_FLAGS?.split(' ').filter(Boolean) ?? []),
            'about:blank',
        ],
        { stdio: 'ignore' },
    );
    try {
        await browserReady();
    } catch (error) {
        chrome.kill();
        throw error;
    }
    return chrome;
};

/** What follows `flag` among the words a script was run with. */
export const optionOf = (words: readonly string[], flag: string): string | undefined => {
    const index = words.indexOf(flag);
    return index >= 0 ? words[index + 1] : undefined;
};
