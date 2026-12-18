/**
 * Turns a folder of AIFF recordings into the game's music library:
 *
 *   node scripts/music/import.ts [folder=~/Documents] [--no-encode]
 *
 * Every track is measured second by second, split into passages where its character shifts, and each
 * passage is given a mood relative to the rest of the library. The result is written to
 * `src/design/musicLibrary.ts`, and each track is encoded to AAC in `public/music/` with macOS's
 * `afconvert`. Measurements are cached, so re-running after adding a track only analyses the new one.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { analyseAiff, readAiffInfo, type SecondFeatures } from './features.ts';

const root = resolve(import.meta.dirname, '../..');
const cacheFolder = join(root, 'node_modules/.cache/liminal-music');
const audioFolder = join(root, 'public/music');
const libraryFile = join(root, 'src/design/musicLibrary.ts');

/** Seconds of context either side of a candidate boundary when judging how much the music changes there. */
const noveltyWindow = 20;
/** The shortest passage worth playing, and the shortest gap between two boundaries. */
const shortestPassage = 40;
/** A track's lead-in and tail count as silence below its loud moments by this many dB. */
const silenceBelowPeak = 28;
const encodeBitRate = 128_000;

type Measured = {
    id: string;
    title: string;
    source: string;
    sampleRate: number;
    duration: number;
    seconds: SecondFeatures[];
};
type Passage = { start: number; end: number; loudness: number; raw: number[] };
const moodAxes = ['brightness', 'depth', 'motion', 'intensity', 'texture'] as const;

const slug = (name: string): string =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

const measure = (source: string): Measured => {
    const title = basename(source, extname(source));
    const id = slug(title);
    const { size, mtimeMs } = statSync(source);
    const { sampleRate } = readAiffInfo(source);
    const cacheFile = join(cacheFolder, `${id}.json`);
    if (existsSync(cacheFile)) {
        const cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
        if (cached.size === size && cached.mtimeMs === mtimeMs)
            return { id, title, source, sampleRate, ...cached.analysis };
    }
    process.stdout.write(`  analysing ${title}…\n`);
    const analysis = analyseAiff(source);
    mkdirSync(cacheFolder, { recursive: true });
    writeFileSync(cacheFile, JSON.stringify({ size, mtimeMs, analysis }));
    return { id, title, source, sampleRate, ...analysis };
};

/** The features compared between seconds, on scales where equal steps sound roughly equally different. */
const vector = (second: SecondFeatures): number[] => [
    second.loudness,
    Math.log2(second.centroid + 1),
    second.low,
    Math.log10(second.flatness + 1e-6),
    second.pulse,
    second.flux,
];

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
const powerMean = (decibels: number[]): number => 10 * Math.log10(mean(decibels.map((db) => 10 ** (db / 10))));

/** Scales each feature to zero mean and unit spread across the whole library. */
const standardiser = (tracks: Measured[]) => {
    const all = tracks.flatMap((track) => track.seconds.map(vector));
    const means = all[0].map((_, k) => mean(all.map((v) => v[k])));
    const spreads = all[0].map((_, k) => Math.sqrt(mean(all.map((v) => (v[k] - means[k]) ** 2))) || 1);
    return (v: number[]) => v.map((value, k) => (value - means[k]) / spreads[k]);
};

const smooth = (rows: number[][], radius: number): number[][] =>
    rows.map((_, t) => {
        const window = rows.slice(Math.max(0, t - radius), t + radius + 1);
        return window[0].map((_, k) => mean(window.map((row) => row[k])));
    });

/** Where the music is playing: from the end of its lead-in silence to the start of its tail. */
const audibleRange = (seconds: SecondFeatures[]): [number, number] => {
    const sorted = seconds.map((s) => s.loudness).sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.95)] - silenceBelowPeak;
    const first = seconds.findIndex((s) => s.loudness >= floor);
    const last = seconds.findLastIndex((s) => s.loudness >= floor);
    return [Math.max(0, first), last + 1];
};

/** Seconds where the music before differs most from the music after: the seams between passages. */
const boundaries = (rows: number[][], [from, to]: [number, number], threshold: number): number[] => {
    const novelty: { at: number; value: number }[] = [];
    for (let t = from + noveltyWindow; t <= to - noveltyWindow; t++) {
        const before = rows.slice(t - noveltyWindow, t);
        const after = rows.slice(t, t + noveltyWindow);
        const distance = Math.hypot(
            ...rows[0].map((_, k) => mean(before.map((r) => r[k])) - mean(after.map((r) => r[k]))),
        );
        novelty.push({ at: t, value: distance });
    }
    const chosen: number[] = [];
    for (const candidate of [...novelty].sort((a, b) => b.value - a.value)) {
        if (candidate.value < threshold) break;
        const clear = [from, to, ...chosen].every((at) => Math.abs(at - candidate.at) >= shortestPassage);
        if (clear) chosen.push(candidate.at);
    }
    return chosen.sort((a, b) => a - b);
};

const passagesOf = (track: Measured, standardise: (v: number[]) => number[], threshold: number): Passage[] => {
    const rows = smooth(
        track.seconds.map((s) => standardise(vector(s))),
        3,
    );
    const range = audibleRange(track.seconds);
    const seams = [range[0], ...boundaries(rows, range, threshold), range[1]];
    const passages: Passage[] = [];
    for (let i = 0; i + 1 < seams.length; i++) {
        const [start, end] = [seams[i], seams[i + 1]];
        if (end - start < shortestPassage * 0.75) continue;
        const seconds = track.seconds.slice(start, end);
        passages.push({
            start,
            end,
            loudness: powerMean(seconds.map((s) => s.loudness)),
            raw: [
                Math.log2(mean(seconds.map((s) => s.centroid)) + 1),
                mean(seconds.map((s) => s.low)),
                mean(seconds.map((s) => s.pulse)) + mean(seconds.map((s) => s.flux)),
                powerMean(seconds.map((s) => s.loudness)),
                mean(seconds.map((s) => Math.log10(s.flatness + 1e-6))),
            ],
        });
    }
    return passages;
};

/** Pearson correlation of `a` against `b` from `offset`, over `a`'s length. */
const correlation = (a: number[], b: number[], offset: number): number => {
    const [meanA, meanB] = [mean(a), mean(b.slice(offset, offset + a.length))];
    let [product, spreadA, spreadB] = [0, 0, 0];
    for (let i = 0; i < a.length; i++) {
        const [x, y] = [a[i] - meanA, b[offset + i] - meanB];
        product += x * y;
        spreadA += x * x;
        spreadB += y * y;
    }
    return product / Math.sqrt(spreadA * spreadB + 1e-9);
};

/** Where `inner`'s level curve runs inside `outer`'s, if it does: the same recording, or a part of it. */
const foundInside = (inner: Measured, outer: Measured): number | undefined => {
    const curve = inner.seconds.slice(10, -10).map((s) => s.loudness);
    const outerCurve = outer.seconds.map((s) => s.loudness);
    for (let offset = 0; offset + curve.length <= outerCurve.length; offset++)
        if (correlation(curve, outerCurve, offset) > 0.98) return offset - 10;
    return undefined;
};

/**
 * Leaves out recordings heard elsewhere in the folder: of two versions of one recording, the one with the
 * lower sample rate (or, at equal rates, the quieter one); and a long track that only strings others together.
 */
const withoutDuplicates = (tracks: Measured[]): Measured[] => {
    const dropped = new Set<string>();
    const covered = new Map<string, number>();
    for (const inner of tracks)
        for (const outer of tracks) {
            if (inner === outer || inner.seconds.length > outer.seconds.length) continue;
            if (foundInside(inner, outer) === undefined) continue;
            if (Math.abs(inner.duration - outer.duration) < 2) dropped.add(lesserVersion(inner, outer).id);
            else covered.set(outer.id, (covered.get(outer.id) ?? 0) + inner.duration);
        }
    for (const track of tracks) if ((covered.get(track.id) ?? 0) >= track.duration * 0.9) dropped.add(track.id);
    for (const id of dropped) console.log(`  leaving out ${id}: heard in another track`);
    return tracks.filter((track) => !dropped.has(track.id));
};

/** Of two versions of one recording, the one with the lower sample rate or, at equal rates, the quieter. */
const lesserVersion = (a: Measured, b: Measured): Measured => {
    if (a.sampleRate !== b.sampleRate) return a.sampleRate < b.sampleRate ? a : b;
    const level = (track: Measured) => powerMean(track.seconds.map((s) => s.loudness));
    return level(a) < level(b) ? a : b;
};

/** Each value's rank among `values`, from 0 (lowest) to 1 (highest). */
const ranks = (values: number[]): number[] => {
    const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
    const result = new Array<number>(values.length);
    order.forEach(({ index }, rank) => {
        result[index] = values.length > 1 ? rank / (values.length - 1) : 0.5;
    });
    return result;
};

const round = (value: number, places = 2): number => Number(value.toFixed(places));

const encode = (track: Measured): void => {
    const target = join(audioFolder, `${track.id}.m4a`);
    if (existsSync(target) && statSync(target).mtimeMs >= statSync(track.source).mtimeMs) return;
    process.stdout.write(`  encoding ${track.title}…\n`);
    mkdirSync(audioFolder, { recursive: true });
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(encodeBitRate), track.source, target]);
};

const writeLibrary = (entries: { track: Measured; passages: Passage[] }[]): void => {
    const all = entries.flatMap(({ passages }) => passages);
    const axisRanks = moodAxes.map((_, axis) => ranks(all.map((p) => p.raw[axis])));
    let index = 0;
    const tracks = entries.map(({ track, passages }) => ({
        id: track.id,
        title: track.title,
        duration: round(track.duration, 1),
        passages: passages.map((p) => {
            const mood = Object.fromEntries(moodAxes.map((axis, k) => [axis, round(axisRanks[k][index])]));
            index++;
            return { start: p.start, end: p.end, loudness: round(p.loudness, 1), mood };
        }),
    }));
    const body = JSON.stringify(tracks, null, 4)
        .replace(/"(\w+)":/g, '$1:')
        .replace(/"/g, "'")
        .replace(/\{\n\s+(start: [^}]*?)\n\s+\}/g, (_, inner: string) => `{ ${inner.replace(/,\n\s+/g, ', ')} }`)
        .replace(/mood: \{\n\s+([^}]*?)\n\s+\}/g, (_, inner: string) => `mood: { ${inner.replace(/,\n\s+/g, ', ')} }`);
    writeFileSync(
        libraryFile,
        `// Generated by scripts/music/import.ts from the recordings themselves: re-run it rather than editing.
import type { MusicTrack } from '../types/music';

/**
 * Every track, split into passages where its character shifts. Times are in seconds into the track;
 * \`loudness\` is the passage's average level in dBFS; each mood axis is the passage's rank in the
 * library, from 0 to 1 (see \`MusicMood\`).
 */
export const musicLibrary: readonly MusicTrack[] = ${body};
`,
    );
    execFileSync(join(root, 'node_modules/.bin/biome'), ['format', '--write', libraryFile], { stdio: 'ignore' });
};

const main = (): void => {
    const folder = resolve(process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? join(homedir(), 'Documents'));
    const sources = readdirSync(folder)
        .filter((name) => /\.aiff?$/i.test(name))
        .sort((a, b) => a.localeCompare(b))
        .map((name) => join(folder, name));
    if (sources.length === 0) throw new Error(`No AIFF files in ${folder}`);
    console.log(`Measuring ${sources.length} tracks from ${folder}`);
    const tracks = withoutDuplicates(sources.map(measure));
    const standardise = standardiser(tracks);
    // A seam is where the change is among the largest anywhere in the library.
    const threshold = 1.1;
    const entries = tracks.map((track) => ({ track, passages: passagesOf(track, standardise, threshold) }));
    writeLibrary(entries);
    for (const { track, passages } of entries)
        console.log(`${track.title.padEnd(32)} ${passages.map((p) => `${p.start}–${p.end}`).join('  ')}`);
    if (!process.argv.includes('--no-encode')) {
        console.log('Encoding');
        tracks.forEach(encode);
    }
    console.log(`Wrote ${libraryFile}`);
};

main();
