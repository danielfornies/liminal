/**
 * Plays a dream from the bed to the front door with nobody at the keys, photographs it on the way and writes a report
 * of it. Needs Google Chrome, and a dev server (`pnpm develop`):
 *
 *     pnpm playthrough [--world "seed=7&preset=lastTrain"] [--every 2] [--minutes 20] [--quality low] [--server url]
 *                      [--leg 10] [--from playthroughs/<name>/dream.json]
 *     pnpm playthrough --report playthroughs/<name> [--share]
 *
 * `--world` is the query of a URL that names a world, `--every` photographs one room in so many, `--minutes` stops
 * after that long in the dream, and `--size` is the pictures' size in pixels. `--from` walks on from where another
 * playthrough left off, and `--leg` does so by itself in a new tab every so many minutes, which lets go of the memory
 * the last one held. `--report` only makes the report again,
 * after `notes.json` beside it was written. `--share` also writes it as one file, `share.html`, to send to someone.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Moment } from '../../src/world/Playthrough.ts';
import { evaluate, inTab, measure, screenshot, sleep, startBrowser, type Tab } from '../browser.ts';
import type { WalkRecord } from './record.ts';
import { writeReport, writeSharedReport } from './report.ts';

const root = resolve(import.meta.dirname, '../..');
/**
 * How long the game may go without a new moment before it counts as hung, in milliseconds: loading takes minutes on a
 * slow machine, and walking from one moment to the next does not.
 */
const patienceMilliseconds = { loading: 600_000, walking: 180_000 };
/** How many times in a row a walk that hung is taken up again before it is given up, with no moment between. */
const mostRevivals = 2;
/** How many photographs are taken between one writing of the report and the next, so that a walk can be followed. */
const reportsEvery = 20;

type Options = {
    world: string;
    server: string;
    every: number;
    minutes: number;
    quality: string;
    size: [number, number];
};

const words = process.argv.slice(2);
const valueOf = (flag: string): string | undefined => {
    const index = words.indexOf(flag);
    return index >= 0 ? words[index + 1] : undefined;
};

const parseOptions = (): Options => {
    const [width = 960, height = 540] = valueOf('--size')?.split('x').map(Number) ?? [];
    return {
        world: valueOf('--world') ?? `seed=${Math.floor(Math.random() * 1e6)}`,
        server: valueOf('--server') ?? 'http://localhost:5173',
        every: Number(valueOf('--every') ?? 1),
        minutes: Number(valueOf('--minutes') ?? Number.POSITIVE_INFINITY),
        leg: Number(valueOf('--leg') ?? Number.POSITIVE_INFINITY),
        from: valueOf('--from'),
        quality: valueOf('--quality') ?? 'medium',
        size: [width, height],
    };
};

/** Keeps what the page complains of, each complaint once, and whether it lost the graphics card, after which it draws nothing. */
const listening = `
    globalThis.complaints = new Set();
    globalThis.hasLostView = false;
    addEventListener('webglcontextlost', () => (globalThis.hasLostView = true), true);
    addEventListener('error', ({ message }) => message && complaints.add(message));
    addEventListener('unhandledrejection', ({ reason }) => complaints.add(String(reason)));
    const { error } = console;
    console.error = (...said) => { complaints.add(said.map(String).join(' ').slice(0, 300)); error(...said); };
`;

type Answer = { moments: Moment[]; due?: Moment; hasEnded: boolean; hasLostView: boolean; complaints: string[] };

/** What has happened since the first \`known\` moments; nothing while the world loads or is too busy to say. */
const ask = async (tab: Tab, known: number): Promise<Answer | undefined> =>
    (await evaluate(
        tab,
        `globalThis.playthrough && ({
            moments: playthrough.moments.slice(${known}),
            due: playthrough.due(),
            hasEnded: playthrough.hasEnded && !playthrough.isHeld,
            hasLostView,
            complaints: [...complaints],
        })`,
    ).catch(() => undefined)) as Answer | undefined;

const copyIn = (folder: string): string => join(folder, 'dream.json');

/** Keeps the world as it was walked so far, to walk on from. */
const keepCopy = async (tab: Tab, folder: string): Promise<void> => {
    const copy = await evaluate(tab, 'playthrough.copy()').catch(() => undefined);
    if (typeof copy === 'string') writeFileSync(copyIn(folder), copy);
};

/** Photographs the moment due, which is `first` moments further along the record than along this tab's. */
const photograph = async (tab: Tab, folder: string, record: WalkRecord, first: number, due: Moment): Promise<void> => {
    const picture = await screenshot(tab);
    const index = first + due.index;
    const name = `frames/${String(index).padStart(4, '0')}.webp`;
    writeFileSync(join(folder, name), Buffer.from(picture, 'base64'));
    record.frames[index] = { ...due, index, photograph: name, measure: await measure(tab, picture) };
    await keepCopy(tab, folder);
    await evaluate(tab, 'playthrough.goOn()');
    const { seconds, zone, archetype, kind } = due;
    console.log(`${(seconds / 60).toFixed(1)} min  ${zone} ${archetype}${kind === 'room' ? '' : `  ${kind}`}`);
};

/**
 * Follows the walk until it is `until` seconds long, or to its end, taking each photograph as it falls due. Returns
 * whether there is more of it to walk.
 */
const follow = async (tab: Tab, folder: string, record: WalkRecord, until: number): Promise<boolean> => {
    const first = record.frames.length;
    let heardAt = Date.now();
    let taken = 0;
    const patience = () => patienceMilliseconds[record.frames.length > first ? 'walking' : 'loading'];
    while (Date.now() - heardAt < patience() && !tab.closed()) {
        const answer = await ask(tab, record.frames.length - first);
        record.complaints = [...new Set([...record.complaints, ...(answer?.complaints ?? [])])];
        if (answer?.hasLostView) break;
        if (answer?.moments.length || answer?.due) heardAt = Date.now();
        for (const moment of answer?.moments ?? [])
            record.frames[first + moment.index] = { ...moment, index: first + moment.index };
        if (answer?.due) {
            await photograph(tab, folder, record, first, answer.due);
            if (++taken % reportsEvery === 0) writeReport(folder, record);
            continue;
        }
        if (answer?.hasEnded) {
            record.outcome = 'finished';
            return false;
        }
        if ((record.frames.at(-1)?.seconds ?? 0) > until) return true;

        await sleep(150);
    }
    record.outcome = 'hung';
    return false;
};

/** Walks one leg in a tab of its own, on from the copy in `folder` if there is one. Returns whether there is more to walk. */
const walkLeg = (options: Options, folder: string, record: WalkRecord, until: number) =>
    inTab({ width: options.size[0], height: options.size[1] }, async (tab): Promise<boolean> => {
        const { server, world, every, quality } = options;
        const walked = existsSync(copyIn(folder)) ? readFileSync(copyIn(folder), 'utf8') : undefined;
        const source = `${listening} globalThis.walkedSoFar = ${JSON.stringify(walked)};`;
        await tab.send('Page.enable');
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source });
        await tab.send('Page.navigate', { url: `${server}/?${world}&playthrough=${every}&quality=${quality}` });
        const goesOn = await follow(tab, folder, record, until);
        await keepCopy(tab, folder);
        return goesOn;
    });

/** Walks leg after leg until the walk is `minutes` longer or over, taking up again one that hung. */
const walk = async (options: Options, folder: string, record: WalkRecord): Promise<void> => {
    const walkedFor = () =>
        existsSync(copyIn(folder)) ? Number(JSON.parse(readFileSync(copyIn(folder), 'utf8')).playSeconds) : 0;
    const end = walkedFor() + options.minutes * 60;
    let revivals = 0;
    while (walkedFor() < end) {
        const before = record.frames.length;
        // A browser of its own for each leg, since one keeps the memory of the tabs it has closed for a while.
        const browser = await startBrowser();
        try {
            const goesOn = await walkLeg(options, folder, record, Math.min(end, walkedFor() + options.leg * 60));
            if (!goesOn && record.outcome === 'finished') return;
            if (goesOn) continue;
        } finally {
            browser.kill();
            writeReport(folder, record);
        }
        const last = record.frames.at(-1);
        revivals = record.frames.length > before ? 0 : revivals + 1;
        if (revivals > mostRevivals) return;

        record.hangs.push(last?.index ?? 0);
        record.outcome = 'stopped';
        console.log('The game stopped answering. Walking on from its last photograph.');
    }
};

const play = async (): Promise<string> => {
    const options = parseOptions();
    const { world, server, from } = options;
    const startedAt = new Date().toISOString();
    const name = `${startedAt.slice(0, 16).replace(/[T:]/g, '-')}-${world.replace(/[^\w]+/g, '-')}`;
    const folder = join(root, 'playthroughs', name);
    mkdirSync(join(folder, 'frames'), { recursive: true });
    if (from) copyFileSync(from, copyIn(folder));
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const record: WalkRecord = {
        world,
        server,
        commit,
        startedAt,
        outcome: 'stopped',
        frames: [],
        complaints: [],
        hangs: [],
    };
    await walk(options, folder, record);
    writeReport(folder, record);
    return folder;
};

const old = valueOf('--report');
const folder = old ? resolve(old) : await play();
const record = JSON.parse(readFileSync(join(folder, 'playthrough.json'), 'utf8')) as WalkRecord;
writeReport(folder, record);
if (words.includes('--share')) writeSharedReport(folder, record);
console.log(`Report: ${join(folder, words.includes('--share') ? 'share.html' : 'index.html')}`);
