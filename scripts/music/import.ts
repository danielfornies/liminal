/**
 * Turns a folder of AIFF recordings into the game's music library:
 *
 *   node scripts/music/import.ts [folder=~/Documents] [--no-encode] [--all]
 *
 * Every track is measured second by second and split into passages where its character shifts. Only
 * the stillest passages are kept (`stillest`; `--all` keeps every one), at most `longestPerRecording` of
 * each recording: each unbroken run of them is
 * cut out of its recording as a clip, given moods relative to the rest of the library, written to
 * `src/design/musicLibrary.ts` and encoded to AAC in `public/music/` with macOS's `afconvert`.
 * A recording in `partedByHand` gives the parts named there instead, however busy they are.
 * Encodings the library no longer plays are removed. Measurements are cached, so re-running after
 * adding a track only analyses the new one.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { analyseAiff, readAiffInfo, type SecondFeatures, writeAiffSlice } from './features.ts';

const root = resolve(import.meta.dirname, '../..');
const cacheFolder = join(root, 'node_modules/.cache/liminal-music');
const audioFolder = join(root, 'public/music');
const libraryFile = join(root, 'src/design/musicLibrary.ts');

/** Seconds of context either side of a candidate boundary when judging how much the music changes there. */
const noveltyWindow = 20;
/** The shortest passage worth playing, and the shortest gap between two boundaries. */
const shortestPassage = 40;
/**
 * The longest passage judged as one: a longer one, where a recording drifts on with no clear seam, is
 * judged in equal parts no longer than this, so its stillest minutes can be kept without its busiest.
 */
const longestPassage = 180;
/** A track's lead-in and tail count as silence below its loud moments by this many dB. */
const silenceBelowPeak = 28;
/**
 * AAC at this rate, with the encoder's best quality, sounds close to MP3 at 192 kbps. The site's size sets it
 * (infra/AGENTS.md): at 128 kbps the drones are about 2 dB cleaner, and a variable rate saves nothing on them.
 */
const encodeBitRate = 112_000;
/**
 * The most seconds kept from any one recording: its stillest passages up to this, the last cut down to its
 * stillest stretch. A piece plays a minute or two, so beyond this one recording adds size more than variety.
 */
const longestPerRecording = 12 * 60;

/**
 * Recordings that stay out of the game though they are in the folder, by id. They still count when the others
 * are measured against one another, so leaving one out never moves where the others are cut.
 */
const leftOut: ReadonlySet<string> = new Set(['artemis-i', 'artemis-ii', 'first-drone', 'the-stolen-child']);

/**
 * Recordings cut by hand into parts of one intensity each, by id. Each part joins the library as a recording of
 * its own, `<id>-<part>`, with its own `trackHints`, so its loudest stretch plays in other places than its
 * drone. The numbers are the seams between a part's passages, in seconds into the recording, its start and end
 * included. These recordings do not count when the others are measured, so they never move where those are cut.
 *
 * A sudden moment, such as a note that falls or a bass that drops in, belongs well inside a passage of less than
 * 90 seconds: more than `fadeIn` after its start and `fadeOut` before its end (`musicConfig`). Such a passage always
 * plays from its start, so the moment is never lost under a fade.
 */
const partedByHand: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
    'she-saw': {
        crest: [600, 765, 924],
        swell: [1460, 1566, 1684],
        ebb: [924, 1037],
        afterglow: [1684, 1797, 1874],
        deep: [1037, 1212, 1380, 1460],
    },
    'a-new-day': {
        drone: [2, 64, 132],
        undertow: [132, 200, 262],
        falling: [262, 350, 418],
        turning: [418, 501, 575],
    },
    ascent: {
        climb: [392, 490, 590, 679],
        plateau: [999, 1125, 1262],
        descent: [1890, 2010, 2148],
    },
    'staring-at-the-world': {
        haze: [152, 270, 401],
        rocking: [700, 782, 861, 962],
        thinning: [1299, 1424],
    },
};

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

        const parts = Math.ceil((end - start) / longestPassage);
        for (let part = 0; part < parts; part++)
            passages.push(
                passageOf(
                    track,
                    start + Math.round(((end - start) * part) / parts),
                    start + Math.round(((end - start) * (part + 1)) / parts),
                ),
            );
    }
    return passages;
};

/** A stretch of a track measured as one passage. */
const passageOf = (track: Measured, start: number, end: number): Passage => {
    const seconds = track.seconds.slice(start, end);
    return {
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
    };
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

/**
 * The share of the library kept, by how still it is: only passages whose motion (pulse and change) ranks
 * among the stillest this fraction of all passages make it into the game, so what plays is the drones and
 * the atmosphere, never the busier stretches. `--all` keeps everything.
 */
const stillest = 0.5;
/**
 * A recording with less than `leastOfEach` seconds in the stillest share gives its next stillest passages too,
 * up to that long, as far as they rank among the stillest this fraction: a drone that drifts a little more
 * than the rest is still heard, and in more than one stretch.
 */
const stillestOfEach = 0.7;
const leastOfEach = 6 * 60;

/** An unbroken run of kept passages from one recording, cut out and served as a file of its own. */
type Clip = { id: string; track: Measured; start: number; end: number; passages: Passage[] };

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * `length` seconds of a passage, measured as a passage of its own: the end that meets a kept neighbour, so
 * the clip runs on unbroken, or else its stillest stretch by pulse and change.
 */
const trimmed = (track: Measured, passage: Passage, length: number, kept: Passage[]): Passage => {
    if (kept.some((other) => other.end === passage.start))
        return passageOf(track, passage.start, passage.start + length);
    if (kept.some((other) => other.start === passage.end)) return passageOf(track, passage.end - length, passage.end);
    const motionAt = (t: number) => track.seconds[t].pulse + track.seconds[t].flux;
    let [best, bestStart, sum] = [Number.POSITIVE_INFINITY, passage.start, 0];
    for (let t = passage.start; t < passage.end; t++) {
        sum += motionAt(t);
        if (t - passage.start + 1 > length) sum -= motionAt(t - length);
        if (t - passage.start + 1 >= length && sum < best) [best, bestStart] = [sum, t - length + 1];
    }
    return passageOf(track, bestStart, bestStart + length);
};

/** A recording's kept passages, stillest first, up to `longestPerRecording` seconds, back in order. */
const capped = (track: Measured, passages: Passage[]): Passage[] => {
    let left = longestPerRecording;
    const kept: Passage[] = [];
    for (const passage of [...passages].sort((a, b) => a.raw[2] - b.raw[2])) {
        const length = passage.end - passage.start;
        if (length <= left) kept.push(passage);
        else if (left >= shortestPassage * 0.75) kept.push(trimmed(track, passage, left, kept));
        else continue;
        left -= Math.min(length, left);
    }
    return kept.sort((a, b) => a.start - b.start);
};

/** Keeps the stillest passages, at most `longestPerRecording` of each recording, and joins each run of neighbouring ones into a clip. */
const clipsOf = (entries: { track: Measured; passages: Passage[] }[], share: number): Clip[] => {
    const motion = ranks(entries.flatMap(({ passages }) => passages.map((p) => p.raw[2])));
    let index = 0;
    const clips: Clip[] = [];
    for (const { track, passages: all } of entries) {
        const ranked = all.map((passage) => ({ passage, motion: motion[index++] }));
        const still: Passage[] = [];
        let seconds = 0;
        for (const { passage, motion } of ranked.sort((a, b) => a.motion - b.motion)) {
            if (motion > share && (motion > stillestOfEach || seconds >= leastOfEach)) break;
            still.push(passage);
            seconds += passage.end - passage.start;
        }
        const passages = capped(track, still);
        let run: Passage[] = [];
        const close = () => {
            if (run.length === 0) return;
            const [start, end] = [run[0].start, run[run.length - 1].end];
            clips.push({ id: `${track.id}-${start}-${end}`, track, start, end, passages: run });
            run = [];
        };
        for (const passage of passages) {
            if (run.length > 0 && run[run.length - 1].end !== passage.start) close();
            run.push(passage);
        }
        close();
    }
    return clips;
};

/** The clips of a recording in `partedByHand`, one for each part. */
const partsOf = (track: Measured): Clip[] =>
    Object.entries(partedByHand[track.id] ?? {}).map(([part, seams]) => {
        const [start, end] = [seams[0], seams[seams.length - 1]];
        const id = `${track.id}-${part}`;
        return {
            id: `${id}-${start}-${end}`,
            track: { ...track, id, title: `${track.title}, ${part}` },
            start,
            end,
            passages: seams.slice(1).map((seam, index) => passageOf(track, seams[index], seam)),
        };
    });

/** The bit rate an encoding was made at, as `afinfo` reports it. */
const bitRateOf = (path: string): number =>
    Number(/bit rate: (\d+)/.exec(execFileSync('afinfo', [path], { encoding: 'utf8' }))?.[1] ?? 0);

/** Whether an encoding is newer than its recording and was made at the current bit rate. */
const upToDate = (target: string, source: string): boolean =>
    existsSync(target) &&
    statSync(target).mtimeMs >= statSync(source).mtimeMs &&
    Math.abs(bitRateOf(target) - encodeBitRate) < encodeBitRate * 0.1;

/** Cuts a clip from its recording and encodes it, unless an up-to-date encoding exists. */
const encode = (clip: Clip): void => {
    const target = join(audioFolder, `${clip.id}.m4a`);
    if (upToDate(target, clip.track.source)) return;
    process.stdout.write(`  encoding ${clip.track.title} ${clock(clip.start)}–${clock(clip.end)}…\n`);
    mkdirSync(audioFolder, { recursive: true });
    mkdirSync(cacheFolder, { recursive: true });
    const slice = join(cacheFolder, `${clip.id}.aif`);
    writeAiffSlice(clip.track.source, clip.start, clip.end, slice);
    try {
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(encodeBitRate), '-q', '127', slice, target]);
    } finally {
        rmSync(slice, { force: true });
    }
};

/** Removes encodings the library no longer plays. */
const removeStale = (clips: Clip[]): void => {
    if (!existsSync(audioFolder)) return;
    const wanted = new Set(clips.map((clip) => `${clip.id}.m4a`));
    for (const name of readdirSync(audioFolder))
        if (name.endsWith('.m4a') && !wanted.has(name)) {
            console.log(`  removing ${name}`);
            rmSync(join(audioFolder, name));
        }
};

const writeLibrary = (clips: Clip[]): void => {
    const all = clips.flatMap(({ passages }) => passages);
    const axisRanks = moodAxes.map((_, axis) => ranks(all.map((p) => p.raw[axis])));
    let index = 0;
    const tracks = clips.map((clip) => ({
        id: clip.id,
        recording: clip.track.id,
        title: `${clip.track.title} ${clock(clip.start)}–${clock(clip.end)}`,
        duration: clip.end - clip.start,
        passages: clip.passages.map((p) => {
            const mood = Object.fromEntries(moodAxes.map((axis, k) => [axis, round(axisRanks[k][index])]));
            index++;
            return { start: p.start - clip.start, end: p.end - clip.start, loudness: round(p.loudness, 1), mood };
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
 * The still, atmospheric stretches of every recording, each cut out as a clip and split into passages
 * where its character shifts. Times are in seconds into the clip; \`loudness\` is the passage's average
 * level in dBFS; each mood axis is the passage's rank among the library's passages, from 0 to 1
 * (see \`MusicMood\`).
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
    const judged = tracks.filter((track) => !(track.id in partedByHand));
    const standardise = standardiser(judged);
    // A seam is where the change is among the largest anywhere in the library.
    const threshold = 1.1;
    const entries = judged.map((track) => ({ track, passages: passagesOf(track, standardise, threshold) }));
    const clips = [
        ...clipsOf(entries, process.argv.includes('--all') ? 1 : stillest).filter(
            ({ track }) => !leftOut.has(track.id),
        ),
        ...tracks.flatMap(partsOf),
    ];
    writeLibrary(clips);
    const total = (seconds: number[]) => Math.round(seconds.reduce((a, b) => a + b, 0) / 60);
    for (const track of tracks) {
        const kept = clips.filter((clip) => clip.track.source === track.source);
        const spans = kept.map((clip) => `${clock(clip.start)}–${clock(clip.end)}`).join('  ');
        console.log(
            `${track.title.padEnd(32)} ${spans || (leftOut.has(track.id) ? '(left out)' : '(nothing still enough)')}`,
        );
    }
    console.log(
        `Kept ${total(clips.map((c) => c.end - c.start))} of ${total(tracks.map((t) => t.duration))} minutes in ${clips.length} clips`,
    );
    if (!process.argv.includes('--no-encode')) {
        console.log('Encoding');
        clips.forEach(encode);
        removeStale(clips);
    }
    console.log(`Wrote ${libraryFile}`);
};

main();
