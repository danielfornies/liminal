/**
 * What the sound scripts share: fetching a recording from Freesound once, decoding it with macOS's `afconvert`,
 * reading and writing the floating-point WAVE files they cut from, and laying the takes of a set down in one file.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
export const cacheFolder = join(root, 'node_modules/.cache/liminal-sounds');

/** A recording on Freesound: its page, and its preview, which the scripts download. */
export type FreesoundRecording = { title: string; author: string; page: string; preview: string };

/** The preview of the recording numbered `id` on Freesound; `uploader` is its author's own number. */
export const previewOf = (id: number, uploader: string): string =>
    `https://cdn.freesound.org/previews/${Math.floor(id / 1000)}/${id}_${uploader}-hq.mp3`;

/** A recording on Freesound by its number there. */
export const freesound = (author: string, id: number, uploader: string, title: string): FreesoundRecording => ({
    title,
    author,
    page: `https://freesound.org/people/${encodeURIComponent(author)}/sounds/${id}/`,
    preview: previewOf(id, uploader),
});

export const decibels = (value: number): number => 20 * Math.log10(value + 1e-12);

/** Downloads a recording once, and decodes it to floating-point samples at `sampleRate`, its channels interleaved. */
const decoded = (
    recording: Pick<FreesoundRecording, 'page' | 'preview'>,
    sampleRate: number,
    channels: 1 | 2,
): Float32Array => {
    mkdirSync(cacheFolder, { recursive: true });
    const name = basename(recording.preview, '.mp3');
    const download = join(cacheFolder, `${name}.mp3`);
    const wave = join(cacheFolder, `${name}-${sampleRate}${channels === 2 ? '-stereo' : ''}.wav`);
    if (!existsSync(download)) {
        process.stdout.write(`  downloading ${recording.page}…\n`);
        execFileSync('curl', ['-sfL', '-o', download, recording.preview]);
    }
    if (!existsSync(wave))
        execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEF32@${sampleRate}`, '-c', String(channels), download, wave]);
    return readWave(readFileSync(wave));
};

/** A recording's samples at `sampleRate`, made mono. */
export const samplesOf = (recording: Pick<FreesoundRecording, 'page' | 'preview'>, sampleRate: number): Float32Array =>
    decoded(recording, sampleRate, 1);

/** The left and the right samples of a stereo recording at `sampleRate`. */
export const stereoSamplesOf = (recording: FreesoundRecording, sampleRate: number): [Float32Array, Float32Array] => {
    const both = decoded(recording, sampleRate, 2);
    const side = (offset: 0 | 1) => new Float32Array(both.length / 2).map((_, i) => both[2 * i + offset]);
    return [side(0), side(1)];
};

/** The samples of a floating-point WAVE file, its channels interleaved. */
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

/** Writes floating-point samples at `sampleRate` as a WAVE file, those of two `channels` interleaved. */
export const writeWave = (samples: Float32Array, sampleRate: number, target: string, channels: 1 | 2 = 1): void => {
    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(36 + samples.byteLength, 4);
    header.write('WAVEfmt ', 8, 'ascii');
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(3, 20);
    header.writeUInt16LE(channels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 4 * channels, 28);
    header.writeUInt16LE(4 * channels, 32);
    header.writeUInt16LE(32, 34);
    header.write('data', 36, 'ascii');
    header.writeUInt32LE(samples.byteLength, 40);
    writeFileSync(target, Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)]));
};

/** The samples with the rumble below about `hertz` taken out. */
export const withoutRumble = (samples: Float32Array, sampleRate: number, hertz = 50): Float32Array => {
    const smoothing = 1 / (1 + 2 * Math.PI * hertz * (1 / sampleRate));
    const out = new Float32Array(samples.length);
    for (let i = 1; i < samples.length; i++) out[i] = smoothing * (out[i - 1] + samples[i] - samples[i - 1]);
    return out;
};

export const energyOf = (samples: Float32Array): number => samples.reduce((sum, sample) => sum + sample * sample, 0);

/** The highest peak of the samples, the level in dB of their loudest 50 ms, and where those start, in samples. */
export const loudestOf = (samples: Float32Array, sampleRate: number): { peak: number; level: number; at: number } => {
    const width = Math.round(0.05 * sampleRate);
    const peak = samples.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
    let loudest = { level: Number.NEGATIVE_INFINITY, at: 0 };
    for (let at = 0; at + width <= samples.length; at += Math.round(width / 10)) {
        const level = decibels(Math.sqrt(energyOf(samples.subarray(at, at + width)) / width));
        if (level > loudest.level) loudest = { level, at };
    }
    return { peak, ...loudest };
};

/** No peak of a take is brought above this. */
export const ceiling = 0.89;

/** A take `gain` times as loud, or as loud as `ceiling` allows, faded in and out over so many seconds. */
export const fadedTake = (
    samples: Float32Array,
    sampleRate: number,
    gain: number,
    fade: { in: number; out: number },
): Float32Array => {
    const loudness = Math.min(gain, ceiling / loudestOf(samples, sampleRate).peak);
    const [fadeIn, fadeOut] = [fade.in, fade.out].map((seconds) => Math.round(seconds * sampleRate));
    return samples.map((sample, i) => {
        const rise = Math.min(1, i / fadeIn);
        const fall = Math.min(1, (samples.length - i) / fadeOut);
        return sample * loudness * rise * (0.5 - 0.5 * Math.cos(Math.PI * fall));
    });
};

/** Mono AAC at this rate keeps a step, a breath or a latch clean. */
const encodeBitRate = 64_000;

/** Lays takes `slotSeconds` apart in one AAC file, `<folder>/<id>.m4a`, which the game splits back into them. */
export const encodeTakes = (
    takes: Float32Array[],
    slotSeconds: number,
    sampleRate: number,
    folder: string,
    id: string,
): void => {
    const slot = Math.round(slotSeconds * sampleRate);
    const sprite = new Float32Array(slot * takes.length);
    takes.forEach((take, index) => sprite.set(take.subarray(0, slot), index * slot));
    mkdirSync(folder, { recursive: true });
    const wave = join(cacheFolder, `${id}.wav`);
    writeWave(sprite, sampleRate, wave);
    try {
        const target = join(folder, `${id}.m4a`);
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(encodeBitRate), '-q', '127', wave, target]);
    } finally {
        rmSync(wave, { force: true });
    }
};

/** Credits every recording each set in `folder` is cut from, as `public/sounds/thunder/CREDITS.md` does. */
export const writeCredits = (
    folder: string,
    heading: string,
    script: string,
    cut: string,
    sets: Record<string, FreesoundRecording[]>,
): void => {
    const rows = Object.entries(sets).flatMap(([id, list]) =>
        list.map((source) => `| \`${id}.m4a\` | ${source.title} | ${source.author} | ${source.page} |`),
    );
    const credits = [
        `# ${heading}`,
        '',
        'Every recording here is from Freesound and dedicated to the public domain under CC0 1.0',
        `(https://creativecommons.org/publicdomain/zero/1.0/). \`scripts/sounds/${script}\` cuts each set from them:`,
        `${cut}, levelled, made mono and encoded as AAC.`,
        '',
        '| File | Recording | By | Source |',
        '| --- | --- | --- | --- |',
        ...new Set(rows),
        '',
    ];
    writeFileSync(join(folder, 'CREDITS.md'), credits.join('\n'));
};

/** How much of a variable bit rate an encoded sound may spend, and what its line in the log says of it. */
type Encoding = { quality: number; id: string; seconds: number };

/** Encodes samples to an AAC file at `target`, one or two channels interleaved, and says how long and how big it came out. */
export const encodeVariable = (
    samples: Float32Array,
    { sampleRate, channels = 1 }: { sampleRate: number; channels?: 1 | 2 },
    target: string,
    { quality, id, seconds }: Encoding,
): void => {
    const wave = join(cacheFolder, `${id}.wav`);
    writeWave(samples, sampleRate, wave, channels);
    try {
        const encoder = ['-s', '3', '-u', 'vbrq', String(quality), '-q', '127'];
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', ...encoder, wave, target]);
    } finally {
        rmSync(wave, { force: true });
    }
    process.stdout.write(`  ${id}: ${seconds.toFixed(1)} s, ${Math.round(statSync(target).size / 1024)} KB\n`);
};
