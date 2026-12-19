/**
 * Cuts the game's recorded sounds from free recordings, every one in the public domain (CC0):
 *
 *   node scripts/sounds/import.ts
 *
 * Each source is downloaded once into a cache and decoded with macOS's `afconvert`. In the stretch of it that
 * is used, the script finds each step or breath, keeps the cleanest takes, evens their loudness and trims the
 * room behind them. It lays each set's takes `slotSeconds` apart (`src/audio/playerSounds.ts`), encodes the
 * set to AAC in `public/sounds/player/` and credits every source in the `CREDITS.md` there.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { type PlayerRecording, playerRecordings } from '../../src/audio/playerSounds.ts';

const root = resolve(import.meta.dirname, '../..');
const cacheFolder = join(root, 'node_modules/.cache/liminal-sounds');
const soundFolder = join(root, 'public/sounds/player');

/** A recording on Freesound, and the part of it used. */
type Source = {
    title: string;
    author: string;
    /** Its page, and its preview, which the script downloads. */
    page: string;
    preview: string;
    /** The stretch used, in seconds; the whole recording when absent. */
    from?: number;
    to?: number;
    /** How many takes to keep from it. */
    takes: number;
    /** How many sounds in a row make one take: 2 for a breath in and out. */
    span?: number;
    /** The fewest seconds between two sounds: a step's toe lands closer after its heel than this. */
    gap?: number;
    /** How far above the room, in dB, a sound must rise to count. */
    rise?: number;
};

/** A recording on Freesound by its number there; `uploader` is the author's own number, which names its preview. */
const freesound = (
    author: string,
    id: number,
    uploader: string,
    title: string,
    take: Omit<Source, 'title' | 'author' | 'page' | 'preview'>,
): Source => ({
    title,
    author,
    page: `https://freesound.org/people/${author}/sounds/${id}/`,
    preview: `https://cdn.freesound.org/previews/${Math.floor(id / 1000)}/${id}_${uploader}-hq.mp3`,
    ...take,
});

const sources = {
    tile: [
        freesound('SpliceSound', 170506, '1480854', 'Footsteps, Tile, Male Sneakers, Slow Pace', { takes: 12 }),
        freesound('SpliceSound', 170501, '1480854', 'Footsteps, Tile, Male Tennis Shoes, Fast Pace', { takes: 4 }),
    ],
    concrete: [freesound('Kinoton', 546827, '2247456', 'Footsteps Leather Concrete', { takes: 14 })],
    wood: [freesound('IENBA', 485421, '9616576', 'Footsteps on wood floor', { takes: 14 })],
    carpet: [
        freesound('SpliceSound', 260116, '1480854', '01-24 Footsteps, Rug, Slippers, Slow Pace', { takes: 12 }),
        freesound('theshuggie', 371017, '4541240', 'Footsteps on carpet', { takes: 3 }),
    ],
    metal: [
        freesound('IENBA', 834029, '9616576', 'Footsteps On Metal', { takes: 9 }),
        freesound('IENBA', 698698, '9616576', 'Game Character Footsteps On Metal', { takes: 6 }),
    ],
    sand: [
        freesound('felix.blume', 705743, '1661766', 'Footsteps wearing sneakers and jeans walking on dry sand', {
            takes: 14,
            from: 0,
            to: 120,
        }),
    ],
    gravel: [freesound('Nox_Sound', 556002, '9250976', 'Footsteps_Mountain_Boots_Gravel_Mono', { takes: 14 })],
    grass: [
        freesound('HenKonen', 682128, '10938187', 'Footsteps Grass', { takes: 7 }),
        freesound('Adielees9', 331167, '4800355', 'Grass_Footsteps', { takes: 7 }),
    ],
    breathing: [
        freesound('exe2be', 512741, '2587400', 'Man breathing regularly then faster', {
            takes: 4,
            to: 11.6,
            span: 2,
            gap: 0.6,
            rise: 8,
        }),
    ],
    panting: [
        freesound('Lashim', 609482, '13113118', 'Quick running breathing and panting', {
            takes: 12,
            from: 1.3,
            to: 11.6,
            span: 2,
            gap: 0.12,
            rise: 8,
        }),
        freesound('exe2be', 512741, '2587400', 'Man breathing regularly then faster', {
            takes: 4,
            from: 11.6,
            span: 2,
            gap: 0.12,
            rise: 8,
        }),
    ],
} satisfies Record<PlayerRecording, Source[]>;

/** Every take is decoded, cut and encoded at this rate. */
const sampleRate = 44_100;
/** Mono AAC at this rate keeps a step or a breath clean. */
const encodeBitRate = 64_000;
/** Each take's loudest 50 ms is brought to this level, in dBFS, and no peak above `ceiling`. */
const takeLoudness = -16;
const ceiling = 0.89;
/** Seconds by which the envelope is measured, and over which it is averaged. */
const hop = 0.005;
const window = 0.02;
/** Seconds kept before a sound's onset, and of fade at a take's end. */
const lead = 0.01;
const fade = 0.04;
/** The room is taken to lie at most this many dB below a recording's loudest sound. */
const deepestRoom = 60;
/** Seconds left silent at the end of each slot, for the encoder's lead-in to push the take into. */
const slotTail = 0.08;

const decibels = (value: number): number => 20 * Math.log10(value + 1e-12);

/** Downloads a source once, and decodes it to mono floating-point samples at `sampleRate`. */
const samplesOf = (source: Source): Float32Array => {
    mkdirSync(cacheFolder, { recursive: true });
    const name = basename(source.preview, '.mp3');
    const download = join(cacheFolder, `${name}.mp3`);
    const decoded = join(cacheFolder, `${name}.wav`);
    if (!existsSync(download)) {
        process.stdout.write(`  downloading ${source.page}…\n`);
        execFileSync('curl', ['-sfL', '-o', download, source.preview]);
    }
    if (!existsSync(decoded))
        execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEF32@${sampleRate}`, '-c', '1', download, decoded]);
    return readWave(readFileSync(decoded));
};

/** The samples of a mono floating-point WAVE file. */
const readWave = (bytes: Buffer): Float32Array => {
    for (let offset = 12; offset < bytes.length; ) {
        const size = bytes.readUInt32LE(offset + 4);
        if (bytes.toString('ascii', offset, offset + 4) === 'data') {
            const data = bytes.subarray(offset + 8, offset + 8 + size);
            return new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
        }
        offset += 8 + size + (size % 2);
    }
    throw new Error('no data in WAVE file');
};

const writeWave = (samples: Float32Array, target: string): void => {
    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(36 + samples.byteLength, 4);
    header.write('WAVEfmt ', 8, 'ascii');
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(3, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 4, 28);
    header.writeUInt16LE(4, 32);
    header.writeUInt16LE(32, 34);
    header.write('data', 36, 'ascii');
    header.writeUInt32LE(samples.byteLength, 40);
    writeFileSync(target, Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)]));
};

/** The samples with the rumble below about 50 Hz taken out. */
const withoutRumble = (samples: Float32Array): Float32Array => {
    const smoothing = 1 / (1 + 2 * Math.PI * 50 * (1 / sampleRate));
    const out = new Float32Array(samples.length);
    for (let i = 1; i < samples.length; i++) out[i] = smoothing * (out[i - 1] + samples[i] - samples[i - 1]);
    return out;
};

/** The level in dB of every `hop`, averaged over `window`. */
const envelope = (samples: Float32Array): number[] => {
    const step = Math.round(hop * sampleRate);
    const width = Math.round(window * sampleRate);
    const levels: number[] = [];
    for (let start = 0; start + width <= samples.length; start += step) {
        let sum = 0;
        for (let i = start; i < start + width; i++) sum += samples[i] * samples[i];
        levels.push(decibels(Math.sqrt(sum / width)));
    }
    return levels;
};

type Take = { samples: Float32Array; peak: number; clarity: number };

/** Each take of a source: a run of `span` sounds, from just before the first to where the room takes over. */
const takesOf = (source: Source, slotSeconds: number): Take[] => {
    const all = withoutRumble(samplesOf(source));
    const first = Math.round((source.from ?? 0) * sampleRate);
    const samples = all.subarray(first, source.to === undefined ? all.length : Math.round(source.to * sampleRate));
    const levels = envelope(samples);
    // A recording gated to silence between its sounds has no room to speak of: take one well below its loudest.
    const sorted = [...levels].sort((a, b) => a - b);
    const room = Math.max(sorted[Math.floor(levels.length * 0.1)], sorted[levels.length - 1] - deepestRoom);
    const rise = source.rise ?? 12;
    const gapFrames = Math.round((source.gap ?? 0.25) / hop);
    const onsets: number[] = [];
    for (let i = 4; i < levels.length; i++) {
        const rising = levels[i] > room + rise && levels[i] - levels[i - 4] > 6;
        if (rising && (onsets.length === 0 || i - onsets[onsets.length - 1] > gapFrames)) onsets.push(i);
    }
    const span = source.span ?? 1;
    const longest = Math.round((slotSeconds - slotTail - lead - window - fade) / hop);
    const takes: Take[] = [];
    for (let k = 0; k + span <= onsets.length; k += span) {
        const onset = onsets[k];
        const next = onsets[k + span] ?? levels.length;
        const limit = Math.min(next - 4, onset + longest);
        let end = onset;
        for (let i = onset; i < limit; i++) if (levels[i] > room + 8) end = i;
        const from = Math.max(0, Math.round((onset * hop - lead) * sampleRate));
        const to = Math.min(samples.length, Math.round(((end + 1) * hop + window + fade) * sampleRate));
        const cut = samples.slice(from, to);
        let peak = 0;
        for (const sample of cut) peak = Math.max(peak, Math.abs(sample));
        const loudest = Math.max(...levels.slice(onset, end + 1));
        if (peak < 0.999 && cut.length > fade * sampleRate * 2)
            takes.push({ samples: cut, peak, clarity: loudest - room });
    }
    return takes;
};

/** The takes most like each other in level among the clear ones: no stamp, no stumble. */
const keep = (takes: Take[], count: number): Take[] => {
    const clear = takes.filter((take) => take.clarity >= 20);
    const levels = clear.map((take) => decibels(take.peak)).sort((a, b) => a - b);
    const typical = levels[Math.floor(levels.length / 2)];
    return [...clear]
        .sort((a, b) => Math.abs(decibels(a.peak) - typical) - Math.abs(decibels(b.peak) - typical))
        .slice(0, count);
};

/** Fades a take in over its lead and out over `fade`, and brings it to `takeLoudness`. */
const finish = ({ samples }: Take): Float32Array => {
    const width = Math.round(0.05 * sampleRate);
    let loudest = 0;
    for (let start = 0; start + width <= samples.length; start += Math.round(width / 4)) {
        let sum = 0;
        for (let i = start; i < start + width; i++) sum += samples[i] * samples[i];
        loudest = Math.max(loudest, Math.sqrt(sum / width));
    }
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    const gain = Math.min(10 ** (takeLoudness / 20) / loudest, ceiling / peak);
    const fadeIn = Math.round(lead * sampleRate);
    const fadeOut = Math.round(fade * sampleRate);
    return samples.map((sample, i) => {
        const rise = Math.min(1, i / fadeIn);
        const fall = Math.min(1, (samples.length - i) / fadeOut);
        return sample * gain * rise * (0.5 - 0.5 * Math.cos(Math.PI * fall));
    });
};

/** Cuts, lays out and encodes one set. */
const importSet = (id: PlayerRecording, list: Source[]): void => {
    const { slotSeconds } = playerRecordings[id];
    const kept = list.flatMap((source) => {
        const takes = takesOf(source, slotSeconds);
        const chosen = keep(takes, source.takes);
        process.stdout.write(`  ${id}: ${chosen.length} of ${takes.length} takes from ${source.page}\n`);
        return chosen.map(finish);
    });
    const slot = Math.round(slotSeconds * sampleRate);
    const sprite = new Float32Array(slot * kept.length);
    kept.forEach((take, index) => sprite.set(take.subarray(0, slot), index * slot));
    mkdirSync(soundFolder, { recursive: true });
    const wave = join(cacheFolder, `${id}.wav`);
    writeWave(sprite, wave);
    try {
        const target = join(soundFolder, `${id}.m4a`);
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(encodeBitRate), '-q', '127', wave, target]);
    } finally {
        rmSync(wave, { force: true });
    }
};

/** Credits every recording a set is cut from, as `public/sounds/thunder/CREDITS.md` does. */
const writeCredits = (): void => {
    const rows = Object.entries(sources).flatMap(([id, list]) =>
        list.map((source) => `| \`${id}.m4a\` | ${source.title} | ${source.author} | ${source.page} |`),
    );
    const credits = [
        "# The player's steps and breathing",
        '',
        'Every recording here is from Freesound and dedicated to the public domain under CC0 1.0',
        '(https://creativecommons.org/publicdomain/zero/1.0/). `scripts/sounds/import.ts` cuts each set from them:',
        'single steps or breaths, levelled, made mono and encoded as AAC.',
        '',
        '| File | Recording | By | Source |',
        '| --- | --- | --- | --- |',
        ...new Set(rows),
        '',
    ];
    writeFileSync(join(soundFolder, 'CREDITS.md'), credits.join('\n'));
};

for (const [id, list] of Object.entries(sources)) importSet(id as PlayerRecording, list);
writeCredits();
