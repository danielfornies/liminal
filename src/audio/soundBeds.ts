import { beatConfig } from '../design/nightlifeBeat';
import { SeededRandom } from '../shared/random';
import type { SoundBed } from '../types/zones';
import type { SoundPlace } from './soundEvents';

/** Looping noise every bed draws on, made once. */
export type NoiseBank = { white: AudioBuffer; brown: AudioBuffer };

export const noiseBuffer = (context: BaseAudioContext, seconds: number, color: 'white' | 'brown'): AudioBuffer => {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < samples.length; i++) {
        const white = Math.random() * 2 - 1;
        previous = color === 'brown' ? (previous + 0.02 * white) / 1.02 : white;
        samples[i] = color === 'brown' ? previous * 3.5 : white;
    }
    return buffer;
};

/** A noise loop starting at a random point, so beds sharing a buffer never line up. */
export const loop = (context: BaseAudioContext, buffer: AudioBuffer): AudioBufferSourceNode => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start(0, Math.random() * buffer.duration);
    return source;
};

/**
 * Two loops of `buffer` from points far apart, one to each ear: noise that surrounds the listener rather than
 * sitting between the eyes.
 */
export const stereoLoop = (context: BaseAudioContext, buffer: AudioBuffer): AudioNode => {
    const merger = context.createChannelMerger(2);
    const start = Math.random() * buffer.duration;
    [start, (start + buffer.duration * (0.3 + Math.random() * 0.4)) % buffer.duration].forEach((offset, channel) => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(merger, 0, channel);
        source.start(0, offset);
    });
    return merger;
};

/**
 * Puts `left` and `right` in the two ears, `width` 1 keeping them apart and 0 folding them into the middle,
 * at the same loudness either way (the two are uncorrelated, so their powers add).
 */
export const spread = (context: BaseAudioContext, left: AudioNode, right: AudioNode, width: number): AudioNode => {
    const merger = context.createChannelMerger(2);
    const near = (1 + width) / 2;
    const far = (1 - width) / 2;
    const norm = 1 / Math.hypot(near, far);
    [left, right].forEach((node, channel) => {
        node.connect(gain(context, near * norm)).connect(merger, 0, channel);
        if (far > 0) node.connect(gain(context, far * norm)).connect(merger, 0, 1 - channel);
    });
    return merger;
};

export const filter = (
    context: BaseAudioContext,
    type: BiquadFilterType,
    frequency: number,
    q = 0.7,
): BiquadFilterNode => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
};

export const gain = (context: BaseAudioContext, level: number): GainNode => {
    const node = context.createGain();
    node.gain.value = level;
    return node;
};

/** Sways `param` around its value by `depth`, `hertz` times a second. */
export const sway = (context: BaseAudioContext, param: AudioParam, hertz: number, depth: number): void => {
    const lfo = context.createOscillator();
    lfo.frequency.value = hertz * (0.85 + Math.random() * 0.3);
    const amount = gain(context, depth);
    lfo.connect(amount).connect(param);
    lfo.start(context.currentTime + Math.random() * 4);
};

/**
 * A bed is made once for each ear, `side` -1 for the left and 1 for the right. Noise loops and swells start
 * at random, so the two drift apart on their own; tones are tuned a hair apart, so the sound turns slowly
 * around the head instead of standing still in the middle of it.
 */
type BedMaker = (context: BaseAudioContext, noise: NoiseBank, side: -1 | 1) => AudioNode;

/**
 * Water lapping at tiled edges: a low, steady wash, and small waves slapping in a narrow, hollow band whose
 * pitch wobbles. The waves come and go at two quick rates out of step, so they lap unevenly rather than
 * swelling slowly like the wind.
 */
const water: BedMaker = (context, noise) => {
    const out = gain(context, 0.1);
    loop(context, noise.brown)
        .connect(filter(context, 'lowpass', 400))
        .connect(out);
    const waves = gain(context, 0.032);
    const hollow = filter(context, 'bandpass', 640, 3.5);
    loop(context, noise.white).connect(hollow).connect(waves).connect(out);
    sway(context, hollow.frequency, 1.9, 170);
    sway(context, waves.gain, 0.83, 0.018);
    sway(context, waves.gain, 1.37, 0.013);
    return out;
};

/** Mains hum: a fundamental and its odd harmonics, through the building's ducts. */
const hum: BedMaker = (context, _noise, side) => {
    const out = filter(context, 'bandpass', 200, 0.8);
    for (const harmonic of [1, 2, 3, 5]) {
        const oscillator = context.createOscillator();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = 100 * harmonic;
        oscillator.detune.value = side * 2.5;
        oscillator.connect(gain(context, 0.035 / harmonic)).connect(out);
        oscillator.start();
    }
    return out;
};

/** A fluorescent or neon buzz: a harsh 120 Hz edge, fluttering. */
const buzz: BedMaker = (context, _noise, side) => {
    const out = gain(context, 0.034);
    const oscillator = context.createOscillator();
    oscillator.type = 'square';
    oscillator.frequency.value = 120;
    oscillator.detune.value = side * 2;
    oscillator
        .connect(filter(context, 'highpass', 900))
        .connect(filter(context, 'lowpass', 4200))
        .connect(out);
    oscillator.start();
    sway(context, out.gain, 7.3, 0.009);
    return out;
};

/** Rain: a bright hiss on the ground and a dull drumming on roofs overhead. */
const rain: BedMaker = (context, noise) => {
    const out = gain(context, 1);
    const hiss = gain(context, 0.05);
    loop(context, noise.white)
        .connect(filter(context, 'highpass', 1200))
        .connect(filter(context, 'lowpass', 7000))
        .connect(hiss)
        .connect(out);
    sway(context, hiss.gain, 0.09, 0.012);
    loop(context, noise.brown)
        .connect(filter(context, 'lowpass', 260))
        .connect(gain(context, 0.07))
        .connect(out);
    return out;
};

/** Wind: a band of noise whose pitch and strength wander in gusts. */
const wind: BedMaker = (context, noise) => {
    const out = gain(context, 0.15);
    const band = filter(context, 'bandpass', 420, 1.1);
    loop(context, noise.white).connect(band).connect(out);
    sway(context, band.frequency, 0.06, 240);
    sway(context, out.gain, 0.11, 0.09);
    const low = gain(context, 0.05);
    loop(context, noise.brown)
        .connect(filter(context, 'lowpass', 180))
        .connect(low)
        .connect(out);
    return out;
};

/** Steam: a high hiss from pipes and coals, surging. */
const steam: BedMaker = (context, noise) => {
    const out = gain(context, 0.026);
    loop(context, noise.white)
        .connect(filter(context, 'highpass', 3800))
        .connect(out);
    sway(context, out.gain, 0.17, 0.018);
    return out;
};

/** The building's own drone: two low tones beating against each other and a fifth above. */
const drone: BedMaker = (context, _noise, side) => {
    const out = gain(context, 0.028);
    const lowpass = filter(context, 'lowpass', 240);
    lowpass.connect(out);
    for (const [frequency, level] of [
        [55, 1],
        [55.35, 0.8],
        [82.6, 0.45],
        [110.2, 0.2],
    ]) {
        const oscillator = context.createOscillator();
        oscillator.frequency.value = frequency;
        oscillator.detune.value = side * 4;
        oscillator.connect(gain(context, level)).connect(lowpass);
        oscillator.start();
    }
    sway(context, out.gain, 0.03, 0.011);
    return out;
};

/** A city far off: the low roar of traffic, cars swelling past, tyres on wet roads. */
const city: BedMaker = (context, noise) => {
    const out = gain(context, 0.11);
    loop(context, noise.brown)
        .connect(filter(context, 'lowpass', 230))
        .connect(out);
    sway(context, out.gain, 0.045, 0.05);
    const tyres = gain(context, 0.008);
    loop(context, noise.white)
        .connect(filter(context, 'bandpass', 700, 0.6))
        .connect(tyres)
        .connect(out);
    sway(context, tyres.gain, 0.07, 0.006);
    return out;
};

/** A stove's low roar; its crackles are separate accents. */
const fire: BedMaker = (context, noise) => {
    const out = gain(context, 0.08);
    loop(context, noise.brown)
        .connect(filter(context, 'lowpass', 320))
        .connect(out);
    sway(context, out.gain, 0.4, 0.025);
    return out;
};

/** A morning outside the window: leaves stirring, faint through the glass. Its birds are separate accents. */
const birds: BedMaker = (context, noise) => {
    const out = gain(context, 0.01);
    loop(context, noise.white)
        .connect(filter(context, 'bandpass', 2600, 0.5))
        .connect(filter(context, 'lowpass', 5000))
        .connect(out);
    sway(context, out.gain, 0.08, 0.006);
    return out;
};

/** Seconds from one tick to the next. */
const tickSeconds = 1;

/**
 * Two seconds of a quartz alarm clock: a tick on the second and a slightly lower, softer tock on the
 * next, each a click of the movement ringing briefly in the plastic case, then silence. The grit in each
 * click is seeded, so the tock is always the softer of the two.
 */
export const clockTicks = (sampleRate: number): Float32Array<ArrayBuffer> => {
    const samples = new Float32Array(Math.round(sampleRate * tickSeconds * 2));
    const clickLength = Math.round(sampleRate * 0.04);
    const grit = new SeededRandom(0x7ac);
    for (const [beat, pitch, level] of [
        [0, 1, 1],
        [1, 0.9, 0.85],
    ]) {
        const offset = Math.round(beat * tickSeconds * sampleRate);
        for (let i = 0; i < clickLength; i++) {
            const t = i / sampleRate;
            const ring = (hertz: number, decay: number, amount: number) =>
                amount * Math.sin(2 * Math.PI * hertz * pitch * t) * Math.exp(-t / decay);
            samples[offset + i] =
                level *
                (ring(3200, 0.0025, 0.45) +
                    ring(1750, 0.008, 0.25) +
                    ring(5600, 0.0012, 0.15) +
                    (grit.next() * 2 - 1) * 0.15 * Math.exp(-t / 0.0008));
        }
    }
    return samples;
};

/** The alarm clock on the nightstand, ticking. */
const clock: BedMaker = (context) => {
    const buffer = context.createBuffer(1, Math.round(context.sampleRate * tickSeconds * 2), context.sampleRate);
    buffer.copyToChannel(clockTicks(context.sampleRate), 0);
    const out = gain(context, 0.05);
    loop(context, buffer).connect(out);
    return out;
};

/** Seconds one bar of the beat takes, four beats. */
const beatSeconds = 60 / beatConfig.beatsPerMinute;

/** A saw tooth between -1 and 1, `hertz` a second, at `seconds`. */
const saw = (hertz: number, seconds: number): number => 2 * ((hertz * seconds) % 1) - 1;

/** Notes the bass stabs on each offbeat of the eight, in hertz: an A minor pulse that dips to C and G. */
const bassLine = [55, 55, 65.41, 55, 55, 55, 49, 65.41] as const;

/** The stab that rings out on the last offbeat of the loop: an A minor seventh, four saws a little apart. */
const stabChord = [220, 261.63, 329.63, 392] as const;

/**
 * Two bars of techno at `beatConfig.beatsPerMinute`, a loop of eight beats: a kick on every beat, an open hat
 * between the kicks, a clap on the second and fourth, and a bass stab on every offbeat that ducks under the
 * kick. The grit of the hats and claps is seeded, so the loop is the same every time.
 */
export const technoLoop = (sampleRate: number): Float32Array<ArrayBuffer> => {
    const beats = 8;
    const samples = new Float32Array(Math.round(sampleRate * beatSeconds * beats));
    const grit = new SeededRandom(0x7ec);
    let bassPhase = 0;
    let filtered = 0;
    let previousGrit = 0;
    for (let i = 0; i < samples.length; i++) {
        const seconds = i / sampleRate;
        const beat = Math.floor(seconds / beatSeconds);
        const sinceBeat = seconds - beat * beatSeconds;
        const sinceOffbeat = (sinceBeat + beatSeconds / 2) % beatSeconds;
        const white = grit.next() * 2 - 1;
        const high = white - previousGrit;
        previousGrit = white;
        const kickPitch = 46 + 120 * Math.exp(-sinceBeat / 0.03);
        bassPhase += kickPitch / sampleRate;
        const kick = Math.sin(2 * Math.PI * bassPhase) * Math.exp(-sinceBeat / 0.14);
        const hat = high * Math.exp(-sinceOffbeat / 0.045) * 0.22;
        const clap = beat % 2 === 1 ? (white * Math.exp(-sinceBeat / 0.07) + high * 0.4) * 0.3 : 0;
        const note = bassLine[beat];
        const duck = 1 - Math.exp(-sinceBeat / 0.09);
        const stab = saw(note, seconds) * Math.exp(-sinceOffbeat / 0.16) * duck * 0.4;
        filtered += (stab - filtered) * 0.12;
        const chord =
            beat === 7
                ? stabChord.reduce((sum, hertz, voice) => sum + saw(hertz * (1 + voice * 0.002), seconds), 0) *
                  Math.exp(-sinceOffbeat / 0.07) *
                  0.05
                : 0;
        samples[i] = kick * 0.85 + hat + clap + filtered + chord;
    }
    const loudest = samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
    for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] / loudest) * 0.92;
    return samples;
};

/** The beat of a club somewhere in the building; the engine opens and closes its walls (`hearBeat`). */
const techno: BedMaker = (context) => {
    const buffer = context.createBuffer(1, Math.round(context.sampleRate * beatSeconds * 8), context.sampleRate);
    buffer.copyToChannel(technoLoop(context.sampleRate), 0);
    const out = gain(context, 0.4);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(out);
    source.start(0);
    return out;
};

/**
 * How each bed is made, how much of it reaches the reverb, and how it is heard: from somewhere in the world,
 * turning as the player turns (`'somewhere'`); from a place in the room; or, if it fills the air all around,
 * spread between the ears as wide as its `width`.
 */
export const bedVoices = {
    water: { make: water, reverb: 0.6, heard: 'somewhere' },
    hum: { make: hum, reverb: 0.2, heard: 'somewhere' },
    buzz: { make: buzz, reverb: 0.15, heard: 'somewhere' },
    rain: { make: rain, reverb: 0.25, heard: { width: 1 } },
    wind: { make: wind, reverb: 0.4, heard: { width: 1 } },
    steam: { make: steam, reverb: 0.3, heard: 'somewhere' },
    drone: { make: drone, reverb: 0.8, heard: { width: 0.85 } },
    city: { make: city, reverb: 0.4, heard: 'somewhere' },
    fire: { make: fire, reverb: 0.2, heard: 'somewhere' },
    birds: { make: birds, reverb: 0.1, heard: { from: 'outdoors' } },
    clock: { make: clock, reverb: 0.05, heard: { from: 'clock' } },
    techno: { make: techno, reverb: 0.45, heard: { width: 0.35 } },
} as const satisfies Record<SoundBed, BedVoice>;

type BedVoice = { make: BedMaker; reverb: number; heard: 'somewhere' | { from: SoundPlace } | { width: number } };

/**
 * A bed as it reaches the ears: one heard from somewhere or from a place is made once, to be placed there;
 * one all around is made once for each ear and spread to its width.
 */
export const makeBed = (context: BaseAudioContext, noise: NoiseBank, bed: SoundBed): AudioNode => {
    const { make, heard }: BedVoice = bedVoices[bed];
    if (typeof heard === 'string' || 'from' in heard) return make(context, noise, 1);
    return spread(context, make(context, noise, -1), make(context, noise, 1), heard.width);
};
