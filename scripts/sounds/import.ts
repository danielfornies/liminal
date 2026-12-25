/**
 * Cuts the game's recorded sounds from free recordings, every one in the public domain (CC0):
 *
 *   node scripts/sounds/import.ts [set…]
 *
 * Each source is downloaded once into a cache and decoded with macOS's `afconvert`. In the stretch of it that
 * is used, the script finds each step or breath and trims the room behind it. Of the steps it keeps those most
 * like one another, every heel landing at the same moment of its take, so that any of them can follow any other
 * as one walker's even gait. It lays each set's takes `slotSeconds` apart (`src/audio/playerSounds.ts`), encodes
 * the set to AAC in `public/sounds/player/` and credits every source in the `CREDITS.md` there.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type PlayerRecording, playerRecordings } from '../../src/audio/playerSounds.ts';
import {
    cacheFolder,
    decibels,
    type FreesoundRecording,
    freesound as recording,
    samplesOf,
    withoutRumble,
    writeWave,
} from './recordings.ts';

const soundFolder = join(resolve(import.meta.dirname, '../..'), 'public/sounds/player');

/** The part of a recording used. */
type Stretch = {
    /** The stretch used, in seconds; the whole recording when absent. */
    from?: number;
    to?: number;
    /** How many takes to keep from it. */
    takes: number;
    /** The fewest seconds between two sounds: a step's toe lands closer after its heel than this. */
    gap?: number;
};

/** What a stretch is cut into: steps, or breaths, each `span` sounds in a row, in and out, `rise` dB above the room. */
type Cut = ({ sound: 'step' } & Stretch) | ({ sound: 'breath'; span: number; rise: number } & Stretch);

/** A recording on Freesound, and what is cut from it. */
type Source = FreesoundRecording & Cut;

/** A recording on Freesound by its number there; `uploader` is the author's own number, which names its preview. */
const freesound = (author: string, id: number, uploader: string, title: string, cut: Cut): Source => ({
    ...recording(author, id, uploader, title),
    ...cut,
});

/** One steady walker on each floor: a second one mixed in is heard as someone else's foot. */
const sources = {
    tile: [
        freesound('SpliceSound', 170506, '1480854', 'Footsteps, Tile, Male Sneakers, Slow Pace', {
            sound: 'step',
            takes: 14,
        }),
    ],
    concrete: [
        freesound('rsellick', 545543, '6233742', 'light footsteps on concrete walking.wav', {
            sound: 'step',
            takes: 14,
        }),
    ],
    wood: [freesound('conleec', 148465, '221578', 'FOLEY_Footsteps_Laminate_001.wav', { sound: 'step', takes: 16 })],
    carpet: [
        freesound('SpliceSound', 260116, '1480854', '01-24 Footsteps, Rug, Slippers, Slow Pace', {
            sound: 'step',
            takes: 14,
        }),
    ],
    metal: [freesound('IENBA', 834029, '9616576', 'Footsteps On Metal', { sound: 'step', takes: 9 })],
    sand: [
        freesound('felix.blume', 705743, '1661766', 'Footsteps wearing sneakers and jeans walking on dry sand', {
            sound: 'step',
            takes: 14,
            from: 0,
            to: 120,
            gap: 0.6,
        }),
    ],
    gravel: [
        freesound('Nox_Sound', 556002, '9250976', 'Footsteps_Mountain_Boots_Gravel_Mono', { sound: 'step', takes: 14 }),
    ],
    grass: [freesound('Adielees9', 331167, '4800355', 'Grass_Footsteps', { sound: 'step', takes: 14 })],
    snow: [
        freesound('mshahen', 559459, '2679905', 'Footsteps or Walking in Hard Crunchy Snow', {
            sound: 'step',
            takes: 14,
            from: 43,
            to: 55,
            gap: 0.3,
        }),
    ],
    ice: [freesound('lwdickens', 263491, '2663250', 'footsteps crunchy ice.wav', { sound: 'step', takes: 14 })],
    mud: [
        freesound('walthamstow_walker', 543930, '12143735', 'walking through thick wet mud 2.wav', {
            sound: 'step',
            takes: 14,
            gap: 0.6,
        }),
    ],
    wading: [freesound('ryansitz', 342932, '5800259', 'Wading in Shallow Water.wav', { sound: 'step', takes: 10 })],
    wadingDeep: [
        freesound('kyles', 637953, '612689', 'water movements more sudden leg out of water.flac', {
            sound: 'step',
            takes: 7,
            gap: 0.8,
        }),
    ],
    breathing: [
        freesound('exe2be', 512741, '2587400', 'Man breathing regularly then faster', {
            sound: 'breath',
            takes: 4,
            to: 11.6,
            span: 2,
            gap: 0.6,
            rise: 8,
        }),
    ],
    panting: [
        freesound('Lashim', 609482, '13113118', 'Quick running breathing and panting', {
            sound: 'breath',
            takes: 12,
            from: 1.3,
            to: 11.6,
            span: 2,
            gap: 0.12,
            rise: 8,
        }),
        freesound('exe2be', 512741, '2587400', 'Man breathing regularly then faster', {
            sound: 'breath',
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
/** A breath's loudest 50 ms, and a typical step's of its set, are brought to this level, in dBFS, and no peak above `ceiling`. */
const takeLoudness = -16;
const ceiling = 0.89;
/** Seconds by which the envelope is measured, and over which it is averaged. */
const hop = 0.005;
const window = 0.02;
/** Seconds kept before a sound's onset, and of fade at a take's end. */
const lead = 0.02;
const fade = 0.04;
/** The room is taken to lie at most this many dB below a recording's loudest sound. */
const deepestRoom = 60;
/** A step is sought where the sound rises this many dB above the room, and is clear when it rises this many. */
const stepRise = 14;
const clearRise = 20;
/** The heel lands where a step first comes to this share of its peak, at most `roll` seconds before its loudest. */
const heelShare = 0.25;
const roll = 0.2;
/** Seconds of quiet kept before the next heel, and how far below its loudest a step has died away, in dB. */
const beforeNext = 0.05;
const diedAway = 42;
/** How far a step may stray from its set's typical one before it stands out as much as in any other way. */
const standsOut = { loudness: 2, brightness: 2.5, weight: 2.5, loudestAfter: 0.03, length: 0.06 } as const;
/** Seconds left silent at the end of each slot, for the encoder's lead-in to push the take into. */
const slotTail = 0.08;

/** The level in dB of every `hop`, averaged over `window`. */
const envelope = (samples: Float32Array): number[] => {
    const width = Math.round(window * sampleRate);
    const levels: number[] = [];
    // A hop is no whole number of samples, so each start is worked out afresh: rounded steps would drift.
    for (let start = 0; start + width <= samples.length; start = Math.round(levels.length * hop * sampleRate)) {
        let sum = 0;
        for (let i = start; i < start + width; i++) sum += samples[i] * samples[i];
        levels.push(decibels(Math.sqrt(sum / width)));
    }
    return levels;
};

/** The samples of the stretch of a recording that is used, their levels, and the level of the room behind them. */
const stretchOf = ({ from = 0, to, ...source }: Source) => {
    const all = withoutRumble(samplesOf(source, sampleRate), sampleRate);
    const samples = all.subarray(
        Math.round(from * sampleRate),
        to === undefined ? all.length : Math.round(to * sampleRate),
    );
    const levels = envelope(samples);
    // A recording gated to silence between its sounds has no room to speak of: take one well below its loudest.
    const sorted = [...levels].sort((a, b) => a - b);
    const room = Math.max(sorted[Math.floor(levels.length * 0.1)], sorted[levels.length - 1] - deepestRoom);
    return { samples, levels, room };
};

const peakOf = (samples: Float32Array): number => samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);

const energyOf = (samples: Float32Array): number => samples.reduce((sum, sample) => sum + sample * sample, 0);

/** The level, in dB, of the loudest 50 ms, and where they start, in samples. */
const loudestOf = (samples: Float32Array): { level: number; at: number } => {
    const width = Math.round(0.05 * sampleRate);
    let loudest = { level: Number.NEGATIVE_INFINITY, at: 0 };
    for (let at = 0; at + width <= samples.length; at += Math.round(width / 10)) {
        const level = decibels(Math.sqrt(energyOf(samples.subarray(at, at + width)) / width));
        if (level > loudest.level) loudest = { level, at };
    }
    return loudest;
};

const middleOf = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

type Take = { samples: Float32Array; loudness: number };

/** Each breath of a source: a run of `span` sounds, from just before the first to where the room takes over. */
const breathsOf = (source: Source & { sound: 'breath' }, slotSeconds: number): Take[] => {
    const { samples, levels, room } = stretchOf(source);
    const { span, rise } = source;
    const gapFrames = Math.round((source.gap ?? 0.25) / hop);
    const onsets: number[] = [];
    for (let i = 4; i < levels.length; i++) {
        const rising = levels[i] > room + rise && levels[i] - levels[i - 4] > 6;
        if (rising && (onsets.length === 0 || i - onsets[onsets.length - 1] > gapFrames)) onsets.push(i);
    }
    const longest = Math.round((slotSeconds - slotTail - lead - window - fade) / hop);
    const takes: Take[] = [];
    for (let k = 0; k + span <= onsets.length; k += span) {
        const onset = onsets[k];
        const limit = Math.min((onsets[k + span] ?? levels.length) - 4, onset + longest);
        let end = onset;
        for (let i = onset; i < limit; i++) if (levels[i] > room + 8) end = i;
        const from = Math.max(0, Math.round((onset * hop - lead) * sampleRate));
        const to = Math.min(samples.length, Math.round(((end + 1) * hop + window + fade) * sampleRate));
        const cut = samples.slice(from, to);
        const clear = Math.max(...levels.slice(onset, end + 1)) - room >= clearRise;
        if (clear && peakOf(cut) < 0.999 && cut.length > fade * sampleRate * 2)
            takes.push({ samples: cut, loudness: loudestOf(cut).level });
    }
    const typical = middleOf(takes.map(({ loudness }) => loudness));
    return takes.sort((a, b) => Math.abs(a.loudness - typical) - Math.abs(b.loudness - typical)).slice(0, source.takes);
};

/** Where each heel lands in a stretch, in samples: a step is the loudest moment of the `gap` around it. */
const heelsOf = ({ samples, levels, room }: ReturnType<typeof stretchOf>, gap: number): number[] => {
    const reach = Math.round(gap / hop);
    const heels: number[] = [];
    for (let i = 0; i < levels.length; i++) {
        if (levels[i] < room + stepRise || levels[i] < Math.max(...levels.slice(Math.max(0, i - reach), i + reach + 1)))
            continue;

        const from = Math.max(0, Math.round((i * hop - roll) * sampleRate));
        const step = samples.subarray(from, Math.round((i * hop + window) * sampleRate));
        const share = heelShare * peakOf(step);
        heels.push(from + step.findIndex((sample) => Math.abs(sample) >= share));
        i += reach;
    }
    return heels;
};

/** How a step sounds, each way it can stand out from the others in a unit of its own (see `standsOut`). */
const characterOf = (samples: Float32Array): Record<keyof typeof standsOut, number> => {
    const { level, at } = loudestOf(samples);
    const energy = energyOf(samples);
    const shareAbove = (hertz: number) => energyOf(withoutRumble(samples, sampleRate, hertz)) / energy;
    return {
        loudness: level,
        brightness: decibels(Math.sqrt(shareAbove(2500))),
        weight: decibels(Math.sqrt(1 - Math.min(shareAbove(150), 0.999))),
        loudestAfter: at / sampleRate,
        length: samples.length / sampleRate,
    };
};

/** The steps of a source most like one another, every heel landing `lead` seconds in. */
const stepsOf = (source: Source & { sound: 'step' }, slotSeconds: number): Take[] => {
    const stretch = stretchOf(source);
    const { samples, room } = stretch;
    const heels = heelsOf(stretch, source.gap ?? 0.35);
    const longest = Math.round((slotSeconds - slotTail - lead) * sampleRate);
    const steps = heels.flatMap((heel, index) => {
        const next = (heels[index + 1] ?? samples.length) - Math.round(beforeNext * sampleRate);
        const from = heel - Math.round(lead * sampleRate);
        if (from < 0) return [];

        const whole = samples.subarray(from, Math.min(next, from + longest));
        const levels = envelope(whole);
        const loudest = Math.max(...levels);
        const gone = Math.max(room + 6, loudest - diedAway);
        const end = Math.round((levels.findLastIndex((level) => level > gone) * hop + window + fade) * sampleRate);
        const cut = whole.slice(0, end);
        return loudest - room >= clearRise && peakOf(cut) < 0.999 && cut.length > 0.1 * sampleRate
            ? [{ samples: cut, character: characterOf(cut) }]
            : [];
    });
    const traits = Object.keys(standsOut) as (keyof typeof standsOut)[];
    const typical = traits.map((trait) => middleOf(steps.map(({ character }) => character[trait])));
    return steps
        .map((step) => ({
            ...step,
            loudness: step.character.loudness,
            strays: traits.reduce(
                (sum, trait, index) => sum + ((step.character[trait] - typical[index]) / standsOut[trait]) ** 2,
                0,
            ),
        }))
        .sort((a, b) => a.strays - b.strays)
        .slice(0, source.takes);
};

/** Fades a take in over its lead and out over `fade`, `gain` times as loud, or as loud as `ceiling` allows. */
const finish = ({ samples }: Take, gain: number): Float32Array => {
    const loudness = Math.min(gain, ceiling / peakOf(samples));
    const fadeIn = Math.round(lead * sampleRate);
    const fadeOut = Math.round(fade * sampleRate);
    return samples.map((sample, i) => {
        const rise = Math.min(1, i / fadeIn);
        const fall = Math.min(1, (samples.length - i) / fadeOut);
        return sample * loudness * rise * (0.5 - 0.5 * Math.cos(Math.PI * fall));
    });
};

/** The takes of a source as they are laid down: breaths all as loud, steps each a little louder or softer, as walked. */
const takesOf = (source: Source, slotSeconds: number): Float32Array[] => {
    const gainFrom = (loudness: number) => 10 ** ((takeLoudness - loudness) / 20);
    if (source.sound === 'breath')
        return breathsOf(source, slotSeconds).map((take) => finish(take, gainFrom(take.loudness)));

    const steps = stepsOf(source, slotSeconds);
    const gain = gainFrom(middleOf(steps.map(({ loudness }) => loudness)));
    return steps.map((take) => finish(take, gain));
};

/** Cuts, lays out and encodes one set. */
const importSet = (id: PlayerRecording, list: Source[]): void => {
    const { slotSeconds } = playerRecordings[id];
    const kept = list.flatMap((source) => {
        const takes = takesOf(source, slotSeconds);
        process.stdout.write(`  ${id}: ${takes.length} takes from ${source.page}\n`);
        return takes;
    });
    const slot = Math.round(slotSeconds * sampleRate);
    const sprite = new Float32Array(slot * kept.length);
    kept.forEach((take, index) => sprite.set(take.subarray(0, slot), index * slot));
    mkdirSync(soundFolder, { recursive: true });
    const wave = join(cacheFolder, `${id}.wav`);
    writeWave(sprite, sampleRate, wave);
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

/** The sets named after the script, or every set. */
const only = process.argv.slice(2);
for (const [id, list] of Object.entries(sources))
    if (only.length === 0 || only.includes(id)) importSet(id as PlayerRecording, list);
writeCredits();
