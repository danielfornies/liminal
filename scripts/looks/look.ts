/**
 * Looks at a few places that between them use most of what the game draws with, and fails if any does not open, complains
 * or shows a blank picture. It says whether a machine can draw the game at all, not whether the rooms look their best.
 * Needs Google Chrome, and the game served, built or not (`pnpm preview` or `pnpm develop`):
 *
 *     pnpm looks [--draws webgpu|webgl] [--only pool,snow] [--server url]
 *
 * `--draws` is what the game must draw with: WebGPU unless it says otherwise. The photographs go to `looks/`, with a page
 * of them all, `looks.html`.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
    evaluate,
    inTab,
    listening,
    type Measure,
    measure,
    screenshot,
    startBrowser,
    type Tab,
    worldOpened,
} from '../browser.ts';

const folder = resolve(import.meta.dirname, '../../looks');
const size = { width: 480, height: 270 };
/** Frames drawn before the photograph is taken, so the light has settled. */
const settleFrames = 12;
/** How long a place may take to open, in milliseconds: a machine that draws without a graphics card needs a minute or more. */
const patienceMilliseconds = 240_000;
/** These places have a contrast (see `measure`) of 0.2 or more, and a blank picture less than 0.01. */
const minimumContrast = 0.08;
/** How many of a place's problems are told. */
const mostProblems = 4;

/** The places looked at, by the query of the URL that opens each. */
const places = {
    bedroom: 'seed=7&view=4.6,3.8,35,-10&quality=low',
    pool: 'seed=7&archetype=grandPool&view=24,16.7,180,-7&quality=low',
    sharpPool: 'seed=7&archetype=grandPool&view=24,16.7,180,-7&quality=low&blur=off',
    street: 'seed=7&archetype=streetSweep&weather=storm&view=24,16.7,180,-7&quality=low',
    drowned: 'seed=7&zone=hotel&stars=2&drowned=0.7&view=13,40,150,-12&quality=low',
    snow: 'seed=7&archetype=snowySpruces&view=24,16.7,180,-7&quality=low',
    lava: 'seed=7&archetype=lavaLake&view=24,16.7,180,-7&quality=low',
    sea: 'seed=7&archetype=seaJetty&weather=storm&wave=0.6&view=24,16.7,180,-7&quality=low',
    statues: 'seed=7&archetype=sculptureHall&view=24,16.7,180,-7&quality=medium',
    mirrors: 'seed=7&archetype=mirrorGallery&view=24,16.7,180,-7&quality=high',
};
type Place = keyof typeof places;
const isPlace = (name: string): name is Place => name in places;

/** What the game can draw with, by the canvas it asks the browser for. */
const canvases = { webgpu: 'webgpu', webgl: 'webgl2' } as const;
type Drawing = keyof typeof canvases;
const isDrawing = (name: string): name is Drawing => name in canvases;

/** For a page to run before its own code: notes which canvas the game draws on, and hides WebGPU if it is not wanted. */
const noting = (draws: Drawing): string => `
    globalThis.canvases = [];
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
        const context = getContext.call(this, kind, ...options);
        if (context) canvases.push(kind);
        return context;
    };
    ${draws === 'webgl' ? `Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined });` : ''}
`;

type Look = { place: Place; seconds: number; problems: string[]; photograph?: string; measure?: Measure };

/** What the page and the browser hold against what was drawn in a tab. */
const complaintsOf = async (tab: Tab, draws: Drawing): Promise<string[]> => {
    const refusals = tab.refusals();
    const answer = await evaluate(tab, '({ canvases, hasLostView, complaints: [...complaints] })').catch(
        () => undefined,
    );
    if (!answer) return ['The page stopped answering', ...refusals];

    const {
        canvases: seen,
        hasLostView,
        complaints,
    } = answer as {
        canvases: string[];
        hasLostView: boolean;
        complaints: string[];
    };
    return [
        ...(seen.includes(canvases[draws]) ? [] : [`The game does not draw with ${draws}`]),
        ...(hasLostView ? ['The game lost the graphics card'] : []),
        ...refusals,
        ...complaints,
    ];
};

const lookAt = async (tab: Tab, server: string, draws: Drawing, place: Place): Promise<Look> => {
    const started = Date.now();
    const seconds = () => Math.round((Date.now() - started) / 1000);
    await tab.send('Page.enable');
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ ${listening} } { ${noting(draws)} }` });
    await tab.send('Page.navigate', { url: `${server}/?${places[place]}` });
    const hasOpened = await worldOpened(tab, settleFrames, patienceMilliseconds);
    // The walk is held still, or a slow machine is too busy drawing the next frame to answer.
    await evaluate(tab, 'globalThis.requestAnimationFrame = () => 0').catch(() => undefined);
    const problems = await complaintsOf(tab, draws);
    if (!hasOpened) problems.unshift(`It did not open in ${seconds()} s`);
    const photograph = await screenshot(tab).catch(() => undefined);
    if (!photograph) return { place, seconds: seconds(), problems: [...problems, 'It could not be photographed'] };

    const measured = await measure(tab, photograph);
    if (measured.contrast < minimumContrast) problems.push('The picture is blank');
    return { place, seconds: seconds(), problems, photograph, measure: measured };
};

/** The first few problems on one line: a single broken shader can bring one for every material. */
const verdict = ({ problems }: Look): string => {
    const told = problems.slice(0, mostProblems).map((problem) => problem.replace(/\s+/g, ' ').slice(0, 300));
    const untold = problems.length - told.length;
    return [...told, ...(untold ? [`and ${untold} more`] : [])].join('; ') || 'fine';
};

const escaped = (text: string): string => text.replace(/[&<>|]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** Every look on one page, the photographs inside it, to open from anywhere. */
const pageOf = (looks: Look[], draws: Drawing): string => `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Looks, ${draws}</title>
<style>
    body { background: #111; color: #ccc; font: 16px/1.4 system-ui; margin: 1rem }
    main { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 480px), 1fr)) }
    figure { margin: 0 } img { width: 100% } .wrong { color: #f88 }
</style>
<main>${looks
    .map(
        (look) => `<figure>
    ${look.photograph ? `<img alt="${look.place}" src="data:image/webp;base64,${look.photograph}">` : ''}
    <figcaption${look.problems.length ? ' class="wrong"' : ''}>${look.place}, ${look.seconds} s: ${escaped(verdict(look))}</figcaption>
</figure>`,
    )
    .join('\n')}</main>
`;

/** The looks as a table, for the page of the run on GitHub. */
const tableOf = (looks: Look[], draws: Drawing): string =>
    [
        `| ${draws} | seconds | brightness | contrast | |`,
        '| --- | --- | --- | --- | --- |',
        ...looks.map(
            (look) =>
                `| ${look.place} | ${look.seconds} | ${look.measure?.brightness.toFixed(2) ?? ''} | ${look.measure?.contrast.toFixed(2) ?? ''} | ${escaped(verdict(look))} |`,
        ),
        '',
    ].join('\n');

const main = async () => {
    const words = process.argv.slice(2);
    const valueOf = (flag: string): string | undefined => {
        const index = words.indexOf(flag);
        return index >= 0 ? words[index + 1] : undefined;
    };
    const server = valueOf('--server') ?? 'http://localhost:5173';
    const draws = valueOf('--draws') ?? 'webgpu';
    if (!isDrawing(draws)) throw new Error(`The game draws with ${Object.keys(canvases).join(' or ')}, not ${draws}`);

    const names = valueOf('--only')?.split(',') ?? Object.keys(places);
    const unknown = names.filter((name) => !isPlace(name));
    if (unknown.length) throw new Error(`No such place: ${unknown.join(', ')}`);

    mkdirSync(folder, { recursive: true });
    const looks: Look[] = [];
    const browser = await startBrowser();
    try {
        // One at a time: without a graphics card, a single place keeps the whole machine busy.
        for (const place of names.filter(isPlace)) {
            const look = await inTab(size, (tab) => lookAt(tab, server, draws, place)).catch(
                (error: unknown): Look => ({ place, seconds: 0, problems: [String(error)] }),
            );
            looks.push(look);
            if (look.photograph) writeFileSync(join(folder, `${place}.webp`), Buffer.from(look.photograph, 'base64'));
            console.log(`${place} in ${look.seconds} s: ${verdict(look)}`);
        }
    } finally {
        browser.kill();
    }
    writeFileSync(join(folder, 'looks.html'), pageOf(looks, draws));
    const { GITHUB_STEP_SUMMARY: summary } = process.env;
    if (summary) appendFileSync(summary, tableOf(looks, draws));
    if (looks.some(({ problems }) => problems.length)) process.exitCode = 1;
};

await main();
