/**
 * Tries out the desktop version as a player has it, and fails if anything is amiss: it opens on the title card, draws a
 * place, keeps a walk as a file when its window is closed in the middle of it, and offers to go on with it when started
 * again. Needs the program, packaged by `pnpm package` in `desktop/`:
 *
 *     node scripts/desktop/tryOut.ts <program> [arguments…]
 *
 * With `BESIDE` set to where the same build is served, it opens the place in Chrome as well, to say which draws faster.
 * The photographs go to `looks/`.
 */
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
    browserReady,
    debuggingPort,
    evaluate,
    inTab,
    listening,
    measure,
    pageShown,
    picturesPerSecond,
    screenshot,
    sleep,
    startBrowser,
    type Tab,
    worldOpened,
} from '../browser.ts';

const [program, ...programArguments] = process.argv.slice(2);
if (!program) throw new Error('Name the program to try out');

const folder = resolve(import.meta.dirname, '../../looks');
const home = mkdtempSync(join(tmpdir(), 'wake-up-'));
/** How long a place may take to open, in milliseconds: a machine that draws without a graphics card needs a minute or more. */
const patienceMilliseconds = 300_000;
const settleFrames = 12;
const minimumContrast = 0.08;
/** A place with much in it, seen from a camera that stands still. */
const place = '?seed=7&archetype=sculptureHall&view=24,16.7,180,-7&quality=low';

const check = (isRight: unknown, wrong: string): void => {
    if (!isRight) throw new Error(wrong);
};

const photographed = async (tab: Tab, name: string): Promise<number> => {
    const photograph = await screenshot(tab);
    writeFileSync(join(folder, `desktop-${name}.webp`), Buffer.from(photograph, 'base64'));
    return (await measure(tab, photograph)).contrast;
};

/** Waits until the page answers `expression` with something true. */
const until = async (tab: Tab, expression: string, wrong: string, milliseconds = patienceMilliseconds) => {
    const started = Date.now();
    while (!(await evaluate(tab, expression).catch(() => false))) {
        if (Date.now() - started > milliseconds) throw new Error(wrong);

        await sleep(500);
    }
};

/** Starts the program, has `work` done with the page it shows, and waits until it has closed by itself. */
const withProgram = async (work: (tab: Tab) => Promise<void>): Promise<void> => {
    const running = spawn(program, [...programArguments, `--remote-debugging-port=${debuggingPort}`], {
        stdio: 'inherit',
        env: { ...process.env, WAKE_UP_HOME: home },
    });
    const ended = new Promise((resolve) => running.once('exit', () => resolve(true)));
    try {
        await browserReady();
        const tab = await pageShown();
        await tab.send('Page.enable');
        await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ ${listening} }` });
        await work(tab);
        await evaluate(tab, 'desktop.quit()').catch(() => undefined);
        check(await Promise.race([ended, sleep(20_000)]), 'It does not close');
    } finally {
        running.kill('SIGKILL');
    }
};

const buttonShown = (text: string): string =>
    `[...document.querySelectorAll('.title-screen button')].find((button) => button.textContent === '${text}' && button.offsetParent)`;

/** Clicks a button of the card as a hand on a mouse does, which is what a browser gives the pointer up for. */
const click = async (tab: Tab, text: string): Promise<void> => {
    await until(tab, `!!${buttonShown(text)}`, `The card offers no “${text}”`);
    const middle = await evaluate(
        tab,
        `(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(${buttonShown(text)}.getBoundingClientRect())`,
    );
    for (const type of ['mousePressed', 'mouseReleased'])
        await tab.send('Input.dispatchMouseEvent', { type, ...(middle as object), button: 'left', clickCount: 1 });
};

const dreamFiles = (): string[] => {
    try {
        return readdirSync(join(home, 'dreams'));
    } catch {
        return [];
    }
};

type Pace = { program: string; openedIn: number; pace: number };
const paces: Pace[] = [];
let windowSize = { width: 1280, height: 720 };

/** Opens the same place in Chrome, in a tab as large as the program's window. */
const besideChrome = async (server: string): Promise<void> => {
    const browser = await startBrowser();
    try {
        await inTab(windowSize, async (tab) => {
            const started = Date.now();
            await tab.send('Page.navigate', { url: `${server}/${place}` });
            check(await worldOpened(tab, settleFrames, patienceMilliseconds), 'The place does not open in Chrome');
            const openedIn = (Date.now() - started) / 1000;
            paces.push({ program: 'Chrome', openedIn, pace: await picturesPerSecond(tab) });
        });
    } finally {
        browser.kill();
    }
};

const firstStart = async (tab: Tab): Promise<void> => {
    await until(tab, `!!${buttonShown('Begin')}`, 'The title card does not open', 60_000);
    check(await evaluate(tab, `!!${buttonShown('quit')}`), 'The card has no way to quit');
    await photographed(tab, 'card');

    windowSize = (await evaluate(tab, '({ width: innerWidth, height: innerHeight })')) as typeof windowSize;
    await tab.send('Page.navigate', { url: `app://wake-up/${place}` });
    const started = Date.now();
    check(await worldOpened(tab, settleFrames, patienceMilliseconds), 'A place does not open');
    const openedIn = (Date.now() - started) / 1000;
    const contrast = await photographed(tab, 'place');
    const adapter = await evaluate(
        tab,
        `navigator.gpu?.requestAdapter().then((adapter) => adapter ? [adapter.info.vendor, adapter.info.architecture, adapter.info.description].join(' ') : 'none')`,
    );
    const complaints = [...((await evaluate(tab, '[...complaints]')) as string[]), ...tab.refusals()];
    check(!complaints.length, `The page complains${complaints.map((complaint) => `: ${complaint}`).join('')}`);
    check(
        contrast > minimumContrast,
        `The picture is blank, with a contrast of ${contrast.toFixed(3)}, on WebGPU adapter ${adapter}`,
    );
    paces.push({ program: 'the desktop version', openedIn, pace: await picturesPerSecond(tab) });

    await tab.send('Page.navigate', { url: 'app://wake-up/?seed=7&quality=low' });
    await click(tab, 'Enter');
    await until(
        tab,
        `Object.keys(localStorage).some((key) => key.startsWith('liminal.world.') && JSON.parse(localStorage[key]).playSeconds > 1)`,
        'No walk is saved',
    );
};

const secondStart = async (tab: Tab): Promise<void> => {
    await until(tab, `!!${buttonShown('Continue')}`, 'The walk is not offered again', 60_000);
    await photographed(tab, 'again');
};

mkdirSync(folder, { recursive: true });
await withProgram(firstStart);
const [file, ...others] = dreamFiles();
check(file && !others.length, 'The walk is not kept as one file');
const [heading] = readFileSync(join(home, 'dreams', file), 'utf8').split('\n');
check(JSON.parse(heading).card.playSeconds > 0, 'The file does not say how long the walk was');
await withProgram(secondStart);
const { BESIDE: beside, GITHUB_STEP_SUMMARY: summary } = process.env;
// Chrome is there to compare with: that it does not start on a busy machine says nothing of the program.
if (beside) await besideChrome(beside).catch((error: unknown) => console.warn(`Nothing to compare with. ${error}`));
const told = paces.map(
    ({ program, openedIn, pace }) =>
        `- ${program} opened a place in ${openedIn.toFixed(1)} s and drew it ${pace.toFixed(1)} times a second`,
);
console.log(['The desktop version is fine.', ...told].join('\n'));
if (summary) appendFileSync(summary, `${told.join('\n')}\n`);
