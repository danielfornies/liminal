/**
 * Photographs every room a custom dream can name, for the title card's gallery of places: each built
 * everywhere by `?archetype=`, seen from just inside one edge of a chunk, looking in. Needs Google Chrome,
 * and a dev server (`pnpm develop`):
 *
 *     node scripts/thumbnails/capture.ts [--missing] [--rooms a,b] [--view v] [--server url]
 *
 * `--missing` takes only rooms with no photograph yet, and `--view` stands the camera at one `?view=` only.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const debuggingPort = 9333;
const outputDirectory = new URL('../../public/thumbnails/', import.meta.url);
/** Pixels of each photograph. */
const size = { width: 480, height: 270 };
/**
 * Where the camera may stand, as `?view=` takes it: just inside each edge of chunk (1, 1), looking in, the
 * north edge first. A room seen from one as a blank wall or solid rock is tried from the next.
 */
const views = ['24,16.7,180,-7', '24,31.3,0,-7', '16.7,24,-90,-7', '31.3,24,90,-7'];
/**
 * The spread of a photograph's brightness over its mean, below which it shows no shapes: a good room shows
 * 0.5 or more, a blank wall or the rock of a passage the camera stands inside about 0.25.
 */
const minimumContrast = 0.35;
/** Frames drawn before the photograph is taken, so the light has settled. */
const settleFrames = 12;
const pageCount = 2;
/** How long a room may take to load and settle; much longer on a machine busy with other work. */
const pageTimeoutMilliseconds = 180_000;

type Options = { server: string; missing: boolean; rooms?: string[]; views: string[] };

const parseOptions = (words: string[]): Options => {
    const valueOf = (flag: string) => {
        const index = words.indexOf(flag);
        return index >= 0 ? words[index + 1] : undefined;
    };
    const view = valueOf('--view');
    return {
        server: valueOf('--server') ?? 'http://localhost:5173',
        missing: words.includes('--missing'),
        rooms: valueOf('--rooms')?.split(','),
        views: view ? [view] : views,
    };
};

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** How long the browser may take to answer one request before it counts as hung. */
const replyTimeoutMilliseconds = 30_000;

type Reply = { result?: Record<string, unknown> };

/** Waits for a browser just started to take requests, which on a busy machine takes several seconds. */
const browserReady = async (): Promise<void> => {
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
type Tab = {
    send: (method: string, parameters?: object) => Promise<Reply>;
    closed: () => boolean;
    close: () => Promise<void>;
};

const openTab = async (): Promise<Tab> => {
    const target = await (
        await fetch(`http://127.0.0.1:${debuggingPort}/json/new?about:blank`, { method: 'PUT' })
    ).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve) => socket.addEventListener('open', resolve));
    const waiting = new Map<number, { resolve: (reply: Reply) => void; reject: (error: Error) => void }>();
    socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data));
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
    await send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
    const close = async () => {
        socket.close();
        await fetch(`http://127.0.0.1:${debuggingPort}/json/close/${target.id}`).catch(() => undefined);
    };
    return { send, closed: () => socket.readyState !== WebSocket.OPEN, close };
};

/** Runs one piece of work in a tab of its own. */
const inTab = async <T>(work: (tab: Tab) => Promise<T>): Promise<T> => {
    const tab = await openTab();
    try {
        return await work(tab);
    } finally {
        await tab.close();
    }
};

const evaluate = async (tab: Tab, expression: string): Promise<unknown> => {
    const reply = await tab.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return (reply.result?.result as { value?: unknown } | undefined)?.value;
};

/** Every room a custom dream can name, as the game itself lists them. */
const allRooms = async (tab: Tab, server: string): Promise<string[]> => {
    await tab.send('Page.navigate', { url: `${server}/?view=0,0,0,0` });
    await sleep(3000);
    const rooms = await evaluate(
        tab,
        "import('/src/design/dreamSteps.ts').then((steps) => steps.stepZones.flatMap(steps.roomsOf))",
    );
    if (!Array.isArray(rooms)) throw new Error('The dev server did not list the rooms');
    return rooms.map(String);
};

/**
 * A room darker than this mean brightness, from 0 to 1, is brightened up to it, by at most `maximumLift`,
 * so that a cave or a sewer shows its shapes in the gallery and still reads as dark.
 */
const liftedBrightness = 0.12;
const maximumLift = 4;

const screenshot = async (tab: Tab): Promise<string> =>
    String((await tab.send('Page.captureScreenshot', { format: 'webp', quality: 72 })).result?.data);

type Measure = { brightness: number; contrast: number };

/**
 * The mean brightness of a photograph, from 0 to 1, and the spread of its brightness over that mean, which
 * brightening leaves as it is. The page itself decodes the photograph to measure it.
 */
const measure = async (tab: Tab, photograph: string): Promise<Measure> => {
    const measured = await evaluate(
        tab,
        `(async () => {
            const blob = await (await fetch('data:image/webp;base64,${photograph}')).blob();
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

/** Loads a room, seen from one view, and waits for its light to settle. */
const load = async (tab: Tab, server: string, room: string, view: string): Promise<void> => {
    const started = Date.now();
    await tab.send('Page.navigate', { url: `${server}/?seed=7&archetype=${room}&view=${view}&quality=medium` });
    let frames = 0;
    while (frames < settleFrames && Date.now() - started < pageTimeoutMilliseconds && !tab.closed()) {
        await sleep(500);
        // A page busy building its world may not answer at once; it is asked again.
        const drawn = await evaluate(tab, 'Number(document.body?.dataset.frames ?? 0)').catch(() => 0);
        frames = Number(drawn ?? 0);
    }
    if (frames < settleFrames) throw new Error(`${room} drew only ${frames} frames`);

    // The title card fades only once the room is built, which can come after its first frames.
    const titleGone = `document.querySelector('.title-screen:not(.end-screen)')?.classList.contains('hidden') ?? true`;
    while (Date.now() - started < pageTimeoutMilliseconds && !(await evaluate(tab, titleGone).catch(() => false)))
        await sleep(500);
    await sleep(1000);
};

type Shot = { photograph: string; contrast: number; lift: number };

/** A photograph of the room the tab shows, brightened if it is dark. */
const shoot = async (tab: Tab): Promise<Shot> => {
    const photograph = await screenshot(tab);
    const { brightness, contrast } = await measure(tab, photograph);
    const lift = Math.min(maximumLift, liftedBrightness / Math.max(brightness, 0.01));
    if (lift <= 1) return { photograph, contrast, lift: 1 };

    await evaluate(tab, `document.documentElement.style.filter = 'brightness(${lift.toFixed(2)})'`);
    await sleep(500);
    return { photograph: await screenshot(tab), contrast, lift };
};

/** Photographs a room from the first view that shows its shapes, or else from the view that shows most. */
const photograph = async (tab: Tab, { server, views }: Options, room: string): Promise<void> => {
    const started = Date.now();
    let best: (Shot & { view: number }) | undefined;
    for (const [view, place] of views.entries()) {
        try {
            await load(tab, server, room, place);
        } catch (error) {
            if (best) break;

            throw error;
        }
        const shot = await shoot(tab);
        if (!best || shot.contrast > best.contrast) best = { ...shot, view };
        if (shot.contrast >= minimumContrast) break;
    }
    if (!best) throw new Error(`${room} has no view`);

    writeFileSync(new URL(`${room}.webp`, outputDirectory), Buffer.from(best.photograph, 'base64'));
    const notes = [
        best.view > 0 ? `from ${views[best.view]}` : '',
        best.lift > 1 ? `lifted ${best.lift.toFixed(1)}×` : '',
        best.contrast < minimumContrast ? `contrast only ${best.contrast.toFixed(2)}` : '',
    ].filter(Boolean);
    console.log(
        `${room} in ${Math.round((Date.now() - started) / 1000)} s${notes.map((note) => `, ${note}`).join('')}`,
    );
};

const main = async () => {
    const options = parseOptions(process.argv.slice(2));
    mkdirSync(outputDirectory, { recursive: true });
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
            'about:blank',
        ],
        { stdio: 'ignore' },
    );
    try {
        await browserReady();
        const rooms = (options.rooms ?? (await inTab((tab) => allRooms(tab, options.server)))).filter(
            (room) => !options.missing || !existsSync(new URL(`${room}.webp`, outputDirectory)),
        );
        console.log(`Photographing ${rooms.length} rooms`);
        // A room that fails goes to the back of the queue once more.
        const queue = rooms.map((room) => ({ room, tries: 0 }));
        await Promise.all(
            Array.from({ length: pageCount }, async () => {
                for (let next = queue.shift(); next; next = queue.shift()) {
                    const { room, tries } = next;
                    await inTab((tab) => photograph(tab, options, room)).catch((error: unknown) => {
                        console.error(String(error));
                        if (tries === 0) queue.push({ room, tries: 1 });
                    });
                }
            }),
        );
    } finally {
        chrome.kill();
    }
};

await main();
