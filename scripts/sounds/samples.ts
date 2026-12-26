/**
 * Cuts the recorded sounds of `src/design/sampleLibrary.ts` from their sources on Freesound, every one CC0:
 *
 *   node scripts/sounds/samples.ts [id …]
 *
 * Each source is downloaded once into a cache. The script cuts the stretch named in `cuts`, takes out the
 * rumble and evens the level: a loop by its average, a sound heard once by its loudest moment. A loop's ends
 * are crossfaded so it comes round without a seam. It encodes each to mono AAC in `public/sounds/`. The
 * songs, crowds, whispers and birds were cut by hand, and are not here.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loopPadding, type SampleId, sampleLibrary } from '../../src/design/sampleLibrary.ts';
import { typedEntries } from '../../src/shared/objects.ts';
import { cacheFolder, previewOf, samplesOf, withoutRumble, writeWave } from './recordings.ts';

const soundFolder = join(resolve(import.meta.dirname, '../..'), 'public/sounds');

/**
 * How a sample is cut from its source: the author's own number on Freesound, which names the preview, the
 * stretch used in seconds, the `rate` it is kept at, and how far to lift or lower it in dB (`trim`) from the
 * level its shape is evened to. A `loop` comes round without a seam. A sound heard `once` fades in and out
 * over `fades` seconds, and one in `spells` does too, then runs on in silence for `rest` seconds.
 */
type Cut = { uploader: string; from: number; to: number; rate: Rate; trim?: number } & (
    | { shape: 'loop' }
    | { shape: 'once'; fades?: Fades }
    | { shape: 'spells'; rest: number; fades?: Fades }
);

/** Seconds a sound heard once fades in and out over. */
type Fades = readonly [number, number];

/**
 * Samples a second. The game dulls a far bed above its `bedBands` and a far call above the first of its
 * `hertz` (`design/samples.ts`), so such a sample keeps nothing above twice that: 11.025 kHz for a bed
 * dulled below 3 kHz, 16 kHz for a call or a duller thing in a room, 22.05 kHz for what is heard bright.
 */
type Rate = 11_025 | 16_000 | 22_050;
const [dull, clear, bright] = [11_025, 16_000, 22_050] as const;

/** Noise behind a call fades in and out gently, rather than starting with it. */
const gently: Fades = [0.6, 1.5];

const cuts = {
    'traffic-night': { uploader: '3287894', rate: dull, from: 33, to: 78, shape: 'loop' },
    'insects-crickets': { uploader: '2098408', rate: bright, from: 84, to: 114, shape: 'loop' },
    'industry-workshop': { uploader: '612689', rate: dull, from: 90, to: 130, shape: 'loop' },
    'offices-ambience': { uploader: '1779874', rate: dull, from: 24, to: 54, shape: 'loop' },
    'cavern-drips': { uploader: '9250976', rate: clear, from: 0, to: 36, shape: 'loop' },
    'torrent-sewer': { uploader: '9250976', rate: dull, from: 0, to: 28, shape: 'loop' },
    'amusements-pinball': { uploader: '1772601', rate: dull, from: 180, to: 225, shape: 'loop' },
    'funfair-crowd': { uploader: '12863902', rate: dull, from: 30, to: 75, shape: 'loop' },
    'fountain-small': { uploader: '639300', rate: bright, from: 21, to: 45, shape: 'loop' },
    'trickle-water': { uploader: '2792951', rate: bright, from: 3, to: 23, shape: 'loop' },
    'fire-crackling': { uploader: '4955305', rate: bright, from: 9, to: 39, shape: 'loop' },
    'hum-vending': { uploader: '12863902', rate: clear, from: 3, to: 23, shape: 'loop' },
    'arcade-game': { uploader: '4508519', rate: clear, from: 0, to: 21.3, shape: 'loop' },
    'organ-carousel': {
        uploader: '866470',
        rate: clear,
        from: 5.8,
        to: 35.4,
        shape: 'spells',
        rest: 15,
        fades: [0.3, 2],
    },
    // Six tick-tocks of 1.1745 s past the crossfade, so the loop keeps the pendulum's beat.
    'organ-fairground': { uploader: '1757921', rate: clear, from: 1, to: 61, shape: 'once', fades: [1.5, 4] },
    'organ-band': { uploader: '18412227', rate: clear, from: 34, to: 99, shape: 'once', fades: [1.5, 4] },
    'organ-dutch': { uploader: '6454997', rate: clear, from: 1, to: 93, shape: 'once', fades: [1.5, 3] },
    'organ-calliope': { uploader: '1085560', rate: clear, from: 101, to: 165, shape: 'once', fades: [1.5, 4] },
    'organ-musicbox': { uploader: '6812364', rate: clear, from: 0, to: 58, shape: 'once', fades: [0.3, 1.5] },
    'ticking-longcase': { uploader: '981397', rate: bright, from: 5.88, to: 14.427, shape: 'loop' },
    'machinery-boiler': { uploader: '2978883', rate: clear, from: 0, to: 20, shape: 'loop' },
    'servers-room': { uploader: '9250976', rate: bright, from: 0, to: 20, shape: 'loop' },
    'washer-laundry': { uploader: '6028322', rate: clear, from: 3, to: 23, shape: 'loop' },
    'bubbles-aquarium': { uploader: '5735740', rate: bright, from: 0, to: 20, shape: 'loop' },
    'bees-hive': { uploader: '5637404', rate: clear, from: 12, to: 36, shape: 'loop' },
    'frogs-crickets': { uploader: '189568', rate: bright, from: 0, to: 30, shape: 'loop' },
    'ringing-rotary': { uploader: '3902754', rate: clear, from: 7.1, to: 25.2, shape: 'spells', rest: 25 },
    'bats-chirping': { uploader: '2524442', rate: bright, from: 3, to: 20, shape: 'loop' },
    'sizzle-bacon': { uploader: '288104', rate: bright, from: 0, to: 20, shape: 'loop' },
    'siren-ambulance': { uploader: '300738', rate: clear, from: 0, to: 23.5, shape: 'once', fades: gently },
    'dog-distant': { uploader: '21830', rate: clear, from: 0, to: 10.3, shape: 'once', fades: gently },
    'horn-beeps': { uploader: '97550', rate: clear, from: 1, to: 12, shape: 'once', fades: gently },
    'train-horn': { uploader: '6456158', rate: clear, from: 0, to: 20.5, shape: 'once', fades: [0.3, 1] },
    'bell-town': { uploader: '3474310', rate: clear, from: 3, to: 20, shape: 'once', fades: gently },
    'strike-twelve': { uploader: '11673893', rate: clear, from: 6.5, to: 34, shape: 'once', fades: [0.5, 2] },
    'gong-bonsho': { uploader: '3200265', rate: clear, from: 0, to: 25, shape: 'once', fades: [0.02, 3] },
    'owl-hoot': { uploader: '9159316', rate: clear, from: 0, to: 4.4, shape: 'once' },
    'woodpecker-drumming': { uploader: '676927', rate: clear, from: 0.5, to: 6, shape: 'once', fades: [0.3, 1] },
    'crow-american': { uploader: '71257', rate: clear, from: 0.3, to: 6.5, shape: 'once' },
    'hawk-red-tailed': { uploader: '2524442', rate: clear, from: 2.2, to: 9.5, shape: 'once' },
    'coyote-howls': { uploader: '2977885', rate: clear, from: 4.5, to: 20, shape: 'once', fades: [0.5, 2] },
    'wolf-solitary': { uploader: '339183', rate: clear, from: 1.4, to: 11, shape: 'once', fades: [0.5, 1.2] },
    'wolf-howl': { uploader: '3862281', rate: clear, from: 0.4, to: 7.6, shape: 'once', fades: [0.3, 1] },
    'wolf-pack': { uploader: '229952', rate: clear, from: 0.6, to: 15.5, shape: 'once', fades: [0.6, 2] },
    'pounding-works': { uploader: '1738686', rate: dull, from: 0, to: 37, shape: 'loop' },
    'groan-metal': { uploader: '9847211', rate: clear, from: 0, to: 9, shape: 'once', fades: [0.3, 1.2] },
    'crane-travelling': { uploader: '8224400', rate: clear, from: 0, to: 14.8, shape: 'once', fades: [1, 2.5] },
    'falling-iron': { uploader: '1134415', rate: clear, from: 6, to: 16.5, shape: 'once', fades: [0.05, 1] },
    'ice-lake': { uploader: '13973196', rate: clear, from: 38.6, to: 44.5, shape: 'once', fades: [0.05, 1.2] },
    'cow-mooing': { uploader: '1661766', rate: clear, from: 0, to: 3.5, shape: 'once' },
    'lift-bell': { uploader: '5620304', rate: clear, from: 0, to: 3.3, shape: 'once' },
    'vacuum-cleaner': { uploader: '384167', rate: clear, from: 0, to: 14, shape: 'once', fades: [0.3, 3] },
    'chime-store': { uploader: '1088850', rate: clear, from: 0, to: 2.4, shape: 'once' },
    'laughter-pool': { uploader: '2416768', rate: clear, from: 1, to: 13, shape: 'once', fades: gently },
    'splash-water': { uploader: '1661766', rate: clear, from: 0, to: 4.5, shape: 'once' },
    'rockfall-stones': { uploader: '5486695', rate: clear, from: 0, to: 14.5, shape: 'once' },
    'alarm-car': { uploader: '10029869', rate: clear, from: 0, to: 8, shape: 'once', fades: gently },
    'slam-car-door': { uploader: '5618682', rate: clear, from: 0, to: 1.5, shape: 'once' },
    'helicopter-flyby': { uploader: '1481531', rate: clear, from: 1, to: 36, shape: 'once', fades: [2, 4] },
    'foghorn-long': { uploader: '2977885', rate: clear, from: 0.8, to: 8, shape: 'once' },
    'car-wet-road': { uploader: '9159316', rate: clear, from: 0, to: 5.8, shape: 'once', fades: [0.3, 0.5] },
    'rats-squeak': { uploader: '2580450', rate: clear, from: 3, to: 10.5, shape: 'once', fades: [0.3, 0.5] },
    'crack-branches': { uploader: '6544544', rate: clear, from: 0.5, to: 2.5, shape: 'once' },
    'growl-wolf': { uploader: '71257', rate: clear, from: 8, to: 16.4, shape: 'loop' },
    'snarl-wolf': { uploader: '71257', rate: clear, from: 23.9, to: 25.9, shape: 'once', fades: [0.03, 0.4] },
    'attack-wolf': { uploader: '2524442', rate: bright, from: 14.3, to: 17, shape: 'once', fades: [0.01, 0.2] },
    // Breaths in and out, from the end of one to the end of another.
    'breath-goat': { uploader: '1492767', rate: clear, from: 5.6, to: 16.4, shape: 'loop' },
    'mutter-goat': { uploader: '9616576', rate: clear, from: 8.2, to: 12.1, shape: 'once', fades: [0.4, 0.6] },
    'scream-goat': { uploader: '13999124', rate: bright, from: 0, to: 2.15, shape: 'once', fades: [0.02, 0.15] },
    'gasp-goat': { uploader: '3411936', rate: clear, from: 1.4, to: 4.8, shape: 'once', fades: [0.02, 0.4] },
    // Three knuckle knocks 0.2 s apart, then the wood's ring dying away.
    'knock-bedroom-door': { uploader: '4772965', rate: clear, from: 0, to: 1.1, shape: 'once', fades: [0.01, 0.2] },
    // The works, and what gets up in them. A press's blow starts the moment it lands.
    'press-stamping': { uploader: '2524442', rate: bright, from: 5.16, to: 6.46, shape: 'once', fades: [0.004, 0.3] },
    'press-plate': { uploader: '18412227', rate: bright, from: 22.43, to: 27.2, shape: 'once', fades: [0.004, 1.2] },
    'press-frame': { uploader: '18412227', rate: bright, from: 32.07, to: 36.6, shape: 'once', fades: [0.004, 1.2] },
    'engine-steam': { uploader: '13123807', rate: bright, from: 0, to: 9.4, shape: 'loop' },
    'engine-room': { uploader: '9398458', rate: clear, from: 0, to: 16.9, shape: 'loop' },
    'conveyor-belt': { uploader: '2247456', rate: clear, from: 2, to: 20, shape: 'loop' },
    'welding-arc': {
        uploader: '1149179',
        rate: bright,
        from: 0.2,
        to: 12.5,
        shape: 'spells',
        rest: 6,
        fades: [0.05, 0.4],
    },
    'transformer-room': { uploader: '612689', rate: clear, from: 0, to: 14, shape: 'loop' },
    'fan-machine-hall': { uploader: '13589881', rate: clear, from: 2, to: 18, shape: 'loop' },
    'steam-trap': {
        uploader: '10345385',
        rate: bright,
        from: 8,
        to: 12.4,
        shape: 'spells',
        rest: 13,
        fades: [0.08, 0.8],
    },
    'hoist-chains': {
        uploader: '612689',
        rate: bright,
        from: 2.5,
        to: 20,
        shape: 'spells',
        rest: 12,
        fades: [0.3, 0.6],
    },
    'robot-arm': { uploader: '8698658', rate: clear, from: 0, to: 5.4, shape: 'spells', rest: 2.5, fades: [0.02, 0.2] },
    'robot-servo': {
        uploader: '9839964',
        rate: bright,
        from: 0,
        to: 1.1,
        shape: 'spells',
        rest: 2.2,
        fades: [0.02, 0.1],
    },
    'ram-pump': { uploader: '17409132', rate: bright, from: 0.4, to: 13, shape: 'loop' },
    'factory-presses': { uploader: '2971579', rate: clear, from: 47, to: 80, shape: 'loop', trim: 5 },
    'factory-robots': { uploader: '1784475', rate: clear, from: 1, to: 27, shape: 'loop', trim: 4 },
    'factory-cannery': { uploader: '2524442', rate: clear, from: 1, to: 24, shape: 'loop', trim: 5 },
    'clang-cage': { uploader: '18412227', rate: clear, from: 6.76, to: 12.7, shape: 'once', fades: [0.005, 1.5] },
    'clang-deep': { uploader: '18412227', rate: clear, from: 13.08, to: 19.5, shape: 'once', fades: [0.005, 1.5] },
    'groan-creaking': { uploader: '14225658', rate: clear, from: 0.4, to: 11.2, shape: 'once', fades: [0.4, 1.5] },
    'screech-metal': { uploader: '1256155', rate: bright, from: 0.1, to: 3, shape: 'once', fades: [0.02, 0.5] },
    'screech-train': { uploader: '57789', rate: bright, from: 0, to: 8.5, shape: 'once', fades: [0.4, 2.5] },
    'stomp-heavy': { uploader: '15618458', rate: dull, from: 4.36, to: 5.6, shape: 'once', fades: [0.004, 0.2] },
    'stomp-plate': { uploader: '8698658', rate: bright, from: 0.86, to: 2.2, shape: 'once', fades: [0.004, 0.3] },
    'drag-iron': { uploader: '11979494', rate: bright, from: 1.68, to: 3.95, shape: 'once', fades: [0.05, 0.5] },
    'drag-pipe': { uploader: '179538', rate: bright, from: 6.6, to: 8.4, shape: 'once', fades: [0.05, 0.3] },
    'breath-machine': { uploader: '3461572', rate: clear, from: 0.6, to: 8.2, shape: 'loop' },
    'motor-clatter': { uploader: '2524442', rate: bright, from: 12, to: 15.6, shape: 'loop' },
    'motor-starter': { uploader: '2524442', rate: bright, from: 11.6, to: 18.2, shape: 'once', fades: [0.02, 0.6] },
    'roar-machine': { uploader: '11653850', rate: bright, from: 10.5, to: 13.4, shape: 'once', fades: [0.02, 0.4] },
    'roar-deep': { uploader: '11653850', rate: bright, from: 12, to: 15, shape: 'once', fades: [0.02, 0.4] },
    'grinder-steel': { uploader: '2247456', rate: bright, from: 33.2, to: 36.6, shape: 'once', fades: [0.01, 0.2] },
    // The locks at the bottom of the sea. The bath's gurgle runs from when its drain first draws air to when it is dry.
    'pump-basement': { uploader: '71257', rate: clear, from: 0.3, to: 17.8, shape: 'loop' },
    'drain-bathtub': { uploader: '1756543', rate: clear, from: 6, to: 28, shape: 'loop' },
    'fill-bathtub': { uploader: '4297074', rate: bright, from: 3, to: 25, shape: 'loop' },
    'gurgle-bath': { uploader: '854782', rate: bright, from: 11.3, to: 20.9, shape: 'once', fades: [0.7, 0.5] },
    'bolt-strong-door': { uploader: '13973196', rate: bright, from: 0.23, to: 1.3, shape: 'once', fades: [0.004, 0.2] },
    'clang-hatch': { uploader: '12458758', rate: clear, from: 1.07, to: 2.5, shape: 'once', fades: [0.004, 0.8] },
    'buzzer-factory': { uploader: '71257', rate: bright, from: 0, to: 2.8, shape: 'once', fades: [0.01, 0.4] },
    'steam-release': { uploader: '300738', rate: bright, from: 0, to: 4.3, shape: 'once', fades: [0.02, 0.8] },
    // What lives in the abyss: a throat's clicks are the run of them its roar breaks up into.
    'shriek-falling': { uploader: '3862281', rate: bright, from: 0.2, to: 7.6, shape: 'once', fades: [0.4, 0.4] },
    'roar-sea': { uploader: '16586370', rate: bright, from: 2.3, to: 7.4, shape: 'once', fades: [0.15, 1] },
    'clicks-throat': { uploader: '16586370', rate: clear, from: 7.6, to: 10.7, shape: 'once', fades: [0.2, 0.2] },
    'squeal-pig': { uploader: '2362629', rate: bright, from: 0.05, to: 2.4, shape: 'once', fades: [0.03, 0.12] },
    'chitter-backwards': {
        uploader: '16752880',
        rate: bright,
        from: 0.2,
        to: 1.72,
        shape: 'once',
        fades: [0.05, 0.03],
    },
    'cracks-sinew': { uploader: '71257', rate: bright, from: 20.7, to: 22.2, shape: 'once', fades: [0.01, 0.2] },
    'undertow-rush': { uploader: '18763192', rate: clear, from: 17, to: 22.8, shape: 'once', fades: [0.05, 0.6] },
} satisfies Partial<Record<SampleId, Cut>>;

/** Variable-rate AAC at this quality spends bits only where a sound needs them, from 0 to 127. */
const encodeQuality = 64;
/** A loop is evened to this average level in dBFS, a sound heard once to this level at its loudest 100 ms. */
const loopLoudness = -21;
const onceLoudness = -12;
/** No peak goes above this. */
const ceiling = 0.89;
/** Seconds a loop's ends are crossfaded over, at most, and a sound heard once fades in and out over unless it says. */
const crossfade = 1.5;
const fades: Fades = [0.02, 0.3];

const rms = (samples: Float32Array): number => {
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    return Math.sqrt(sum / samples.length);
};

const peakOf = (samples: Float32Array): number => samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);

/** The level of the loudest 100 ms. */
const loudestOf = (samples: Float32Array, rate: Rate): number => {
    const width = Math.round(0.1 * rate);
    let loudest = 0;
    for (let start = 0; start + width <= samples.length; start += Math.round(width / 4))
        loudest = Math.max(loudest, rms(samples.subarray(start, start + width)));
    return loudest;
};

/** `samples`, `measured` as loud, evened to `level`, lifted or lowered by `trim` dB, no peak above `ceiling`. */
const evened = (samples: Float32Array, measured: number, level: number, trim: number): Float32Array => {
    const gain = Math.min(10 ** ((level + trim) / 20) / measured, ceiling / peakOf(samples));
    return samples.map((sample) => sample * gain);
};

/**
 * The stretch made to come round without a seam: its opening crossfaded, at equal power, into its end. The
 * loop starts where that crossfade ended, so its last sample runs on into its first.
 */
const looped = (samples: Float32Array, rate: Rate): Float32Array => {
    const overlap = Math.min(Math.round(crossfade * rate), Math.floor(samples.length / 4));
    const loop = samples.slice(overlap);
    const tail = loop.length - overlap;
    for (let i = 0; i < overlap; i++) {
        const t = (i + 0.5) / overlap;
        loop[tail + i] = loop[tail + i] * Math.cos((t * Math.PI) / 2) + samples[i] * Math.sin((t * Math.PI) / 2);
    }
    return loop;
};

/** The stretch faded in and out over `seconds`. */
const faded = (samples: Float32Array, rate: Rate, seconds: Fades = fades): Float32Array => {
    const [fadeIn, fadeOut] = seconds.map((each) => Math.round(each * rate));
    return samples.map((sample, i) => sample * Math.min(1, i / fadeIn, (samples.length - i) / fadeOut));
};

/** A loop with its own ends repeated over the `loopPadding` the encoder's priming and padding take. */
const padded = (loop: Float32Array, rate: Rate): Float32Array => {
    const pad = Math.round(loopPadding * rate);
    const out = new Float32Array(loop.length + 2 * pad);
    out.set(loop.subarray(loop.length - pad), 0);
    out.set(loop, pad);
    out.set(loop.subarray(0, pad), pad + loop.length);
    return out;
};

/** The sample `id` cut from its source as `cut` says. */
const cutSample = (id: SampleId, cut: Cut): Float32Array => {
    const { source } = sampleLibrary.find((sample) => sample.id === id) ?? {};
    const number = Number(source?.match(/\/sounds\/(\d+)\//)?.[1]);
    if (!source || !number) throw new Error(`${id} has no Freesound page in the library`);

    const { rate } = cut;
    const recording = { page: source, preview: previewOf(number, cut.uploader) };
    const all = withoutRumble(samplesOf(recording, rate), rate);
    const stretch = all.slice(Math.round(cut.from * rate), Math.round(cut.to * rate));
    const trim = cut.trim ?? 0;
    switch (cut.shape) {
        case 'loop': {
            const loop = looped(stretch, rate);
            return padded(evened(loop, rms(loop), loopLoudness, trim), rate);
        }
        case 'once': {
            const once = faded(stretch, rate, cut.fades);
            return evened(once, loudestOf(once, rate), onceLoudness, trim);
        }
        case 'spells': {
            const spell = faded(stretch, rate, cut.fades);
            const loop = new Float32Array(spell.length + Math.round(cut.rest * rate));
            loop.set(evened(spell, loudestOf(spell, rate), onceLoudness, trim));
            return padded(loop, rate);
        }
    }
};

const chosen = process.argv.slice(2);
mkdirSync(cacheFolder, { recursive: true });
for (const [id, cut] of typedEntries<SampleId, Cut>(cuts)) {
    if (!cut || (chosen.length > 0 && !chosen.includes(id))) continue;

    const wave = join(cacheFolder, `${id}.wav`);
    const target = join(soundFolder, `${id}.m4a`);
    writeWave(cutSample(id, cut), cut.rate, wave);
    try {
        const quality = ['-s', '3', '-u', 'vbrq', String(encodeQuality), '-q', '127'];
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', ...quality, wave, target]);
    } finally {
        rmSync(wave, { force: true });
    }
    process.stdout.write(
        `  ${id}: ${(cut.to - cut.from).toFixed(1)} s, ${Math.round(statSync(target).size / 1024)} KB\n`,
    );
}
