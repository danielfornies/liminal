/**
 * Photographs every room a custom dream can name, for the title card's gallery of places: each built
 * everywhere by `?archetype=`, seen from just inside one edge of a chunk, looking in. Needs Google Chrome,
 * and a dev server (`pnpm develop`):
 *
 *     node scripts/thumbnails/capture.ts [--missing] [--rooms a,b] [--view v] [--server url]
 *
 * With `--store` it photographs the places a store's page shows instead, or those `--rooms` names, as large and as fine
 * as a store asks for, into `looks/store/`.
 *
 * `--missing` takes only rooms with no photograph yet, and `--view` stands the camera at one `?view=` only.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { evaluate, inTab, measure, screenshot, sleep, startBrowser, type Tab, worldOpened } from '../browser.ts';

/** How the photographs are taken: into which folder, how many pixels large, and whether a dark room is brightened. */
const manners = {
    gallery: {
        folder: new URL('../../thumbnails/', import.meta.url),
        size: { width: 480, height: 270 },
        quality: 'medium',
        format: 'webp',
        lifts: true,
        pages: 2,
    },
    // One at a time: a place drawn this large may be all a machine can do.
    store: {
        folder: new URL('../../looks/store/', import.meta.url),
        size: { width: 1920, height: 1080 },
        quality: 'high',
        format: 'png',
        lifts: false,
        pages: 1,
    },
} as const;
type Manner = (typeof manners)[keyof typeof manners];
/** The places a store's page shows, as unlike each other as the dream is. */
const storeRooms = [
    'swimHall',
    'stoppedSun',
    'haloSquare',
    'trapperCabin',
    'chessHall',
    'frescoGallery',
    'memoryRoom',
    'spiralHill',
    'moonCistern',
    'greatSteps',
    'willowPavilion',
    'hallOfSaints',
    'bowlingAlley',
    'wellOfDoors',
    'fallenGate',
    'villaCrossing',
];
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
/** How long a room may take to load and settle; much longer on a machine busy with other work. */
const pageTimeoutMilliseconds = 180_000;

type Options = { server: string; missing: boolean; rooms?: string[]; views: string[]; manner: Manner };

const parseOptions = (words: string[]): Options => {
    const valueOf = (flag: string) => {
        const index = words.indexOf(flag);
        return index >= 0 ? words[index + 1] : undefined;
    };
    const view = valueOf('--view');
    const isForStore = words.includes('--store');
    return {
        server: valueOf('--server') ?? 'http://localhost:5173',
        missing: words.includes('--missing'),
        rooms: valueOf('--rooms')?.split(',') ?? (isForStore ? storeRooms : undefined),
        views: view ? [view] : views,
        manner: isForStore ? manners.store : manners.gallery,
    };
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

/** Loads a room, seen from one view, and waits for its light to settle. */
const load = async (tab: Tab, { server, manner }: Options, room: string, view: string): Promise<void> => {
    await tab.send('Page.navigate', {
        url: `${server}/?seed=7&archetype=${room}&view=${view}&quality=${manner.quality}`,
    });
    if (!(await worldOpened(tab, settleFrames, pageTimeoutMilliseconds))) throw new Error(`${room} did not open`);

    await sleep(1000);
};

type Shot = { photograph: string; contrast: number; lift: number };

/** A photograph of the room the tab shows, brightened if it is dark. */
const shoot = async (tab: Tab, { format, lifts }: Manner): Promise<Shot> => {
    const photograph = await screenshot(tab, format);
    const { brightness, contrast } = await measure(tab, photograph);
    const lift = Math.min(maximumLift, liftedBrightness / Math.max(brightness, 0.01));
    if (lift <= 1 || !lifts) return { photograph, contrast, lift: 1 };

    await evaluate(tab, `document.documentElement.style.filter = 'brightness(${lift.toFixed(2)})'`);
    await sleep(500);
    return { photograph: await screenshot(tab, format), contrast, lift };
};

/** Photographs a room from the first view that shows its shapes, or else from the view that shows most. */
const photograph = async (tab: Tab, options: Options, room: string): Promise<void> => {
    const { views, manner } = options;
    const started = Date.now();
    let best: (Shot & { view: number }) | undefined;
    for (const [view, place] of views.entries()) {
        try {
            await load(tab, options, room, place);
        } catch (error) {
            if (best) break;

            throw error;
        }
        const shot = await shoot(tab, manner);
        if (!best || shot.contrast > best.contrast) best = { ...shot, view };
        if (shot.contrast >= minimumContrast) break;
    }
    if (!best) throw new Error(`${room} has no view`);

    writeFileSync(new URL(`${room}.${manner.format}`, manner.folder), Buffer.from(best.photograph, 'base64'));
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
    const { folder, format, size, pages } = options.manner;
    mkdirSync(folder, { recursive: true });
    const browser = await startBrowser();
    try {
        const rooms = (options.rooms ?? (await inTab(size, (tab) => allRooms(tab, options.server)))).filter(
            (room) => !options.missing || !existsSync(new URL(`${room}.${format}`, folder)),
        );
        console.log(`Photographing ${rooms.length} rooms`);
        // A room that fails goes to the back of the queue once more.
        const queue = rooms.map((room) => ({ room, tries: 0 }));
        await Promise.all(
            Array.from({ length: pages }, async () => {
                for (let next = queue.shift(); next; next = queue.shift()) {
                    const { room, tries } = next;
                    await inTab(size, (tab) => photograph(tab, options, room)).catch((error: unknown) => {
                        console.error(String(error));
                        if (tries === 0) queue.push({ room, tries: 1 });
                    });
                }
            }),
        );
    } finally {
        browser.kill();
    }
};

await main();
