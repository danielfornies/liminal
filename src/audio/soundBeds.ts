import { loopPadding } from '../design/sampleLibrary';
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

/** A recorded loop coming round without a seam, from `start` of the way through it, as if it had been running a while. */
export const recordedLoop = (
    context: BaseAudioContext,
    buffer: AudioBuffer,
    start: number = Math.random(),
): AudioBufferSourceNode => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = loopPadding;
    source.loopEnd = buffer.duration - loopPadding;
    source.start(0, loopPadding + start * (buffer.duration - 2 * loopPadding));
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

/** How long the machinery takes to come round again, in seconds: four falls of the great press. */
const machineSeconds = 9.6;

/** A blow of the machinery: when in its round it falls, how low it rings, how long and how hard. */
type Blow = { at: number; hertz: number; ring: number; level: number };

const machineBlows: readonly Blow[] = [
    // The great press, its floor shuddering under it.
    ...[0, 2.4, 4.8, 7.2].map((at) => ({ at, hertz: 41, ring: 0.42, level: 1 })),
    // A lighter hammer answering it, always a little late.
    ...[1.27, 3.67, 6.07, 8.47].map((at) => ({ at, hertz: 96, ring: 0.12, level: 0.4 })),
    // Plate dropped on plate, once a round.
    { at: 5.55, hertz: 288, ring: 0.5, level: 0.22 },
    { at: 5.72, hertz: 251, ring: 0.4, level: 0.13 },
];

/**
 * One round of the machinery behind the walls: engines turning over far below hearing's floor, a great press, a
 * hammer, a ratchet and the breath of steam after each blow. Everything in it comes round whole, so it loops
 * without a seam.
 */
export const machineRound = (sampleRate: number): Float32Array<ArrayBuffer> => {
    const samples = new Float32Array(Math.round(sampleRate * machineSeconds));
    const grit = new SeededRandom(0x6ea2);
    const cycles = (hertz: number) => (2 * Math.PI * Math.round(hertz * machineSeconds)) / samples.length;
    const [engine, second, beat, ratchet] = [cycles(36), cycles(54.2), cycles(2.5), Math.round(sampleRate * 0.15)];
    let breath = 0;
    for (let i = 0; i < samples.length; i++) {
        const turning = 0.7 + 0.3 * Math.sin(beat * i);
        breath += (grit.next() * 2 - 1 - breath) * 0.12;
        const tick = (i % ratchet) / sampleRate;
        samples[i] =
            turning * (0.16 * Math.sin(engine * i) + 0.08 * Math.sin(second * i)) +
            breath * 0.1 * turning +
            (grit.next() * 2 - 1) * 0.045 * Math.exp(-tick / 0.004);
    }
    for (const { at, hertz, ring, level } of machineBlows) {
        const start = Math.round(at * sampleRate);
        const length = Math.round(ring * 5 * sampleRate);
        let hiss = 0;
        for (let i = 0; i < length; i++) {
            const t = i / sampleRate;
            const fading = Math.exp(-t / ring);
            hiss += (grit.next() * 2 - 1 - hiss) * 0.35;
            const struck = Math.sin(2 * Math.PI * hertz * t) + 0.35 * Math.sin(2 * Math.PI * hertz * 2.76 * t) * fading;
            const steam = hiss * 0.2 * Math.min(1, t / 0.15) * Math.exp(-t / (ring * 1.6));
            samples[(start + i) % samples.length] += level * (struck * fading * Math.min(1, t / 0.002) + steam) * 0.5;
        }
    }
    return samples;
};

/** The works going on behind every wall. */
const machines: BedMaker = (context) => {
    const samples = machineRound(context.sampleRate);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    const out = gain(context, 0.34);
    loop(context, buffer).connect(out);
    return out;
};

/** How long one round of the sea lasts, in seconds, and its waves: when each breaks, how hard, and how long it draws back. */
const surfSeconds = 34;
const surfWaves = [
    { at: 3.4, level: 0.9, back: 3.6 },
    { at: 11.2, level: 0.55, back: 2.6 },
    { at: 17.9, level: 0.7, back: 3.1 },
    { at: 27.3, level: 1, back: 4.2 },
];

/**
 * One round of waves coming in for one ear: each gathers in a low roar, falls all at once, and draws back hissing over
 * the sand, over the rumble of all those further out. It comes round whole.
 */
export const surfRound = (sampleRate: number, seed: number): Float32Array<ArrayBuffer> => {
    const samples = new Float32Array(Math.round(sampleRate * surfSeconds));
    const grit = new SeededRandom(seed);
    // Each wave reaches one ear a little before the other.
    const waves = surfWaves.map((wave) => ({ ...wave, at: wave.at + grit.range(-0.25, 0.25) }));
    const smooth = (hertz: number) => 1 - Math.exp((-2 * Math.PI * hertz) / sampleRate);
    const [deepest, deep, middling] = [smooth(70), smooth(240), smooth(1500)];
    let [rumble, roar, wash] = [0, 0, 0];
    for (let i = -sampleRate; i < samples.length; i++) {
        const white = grit.next() * 2 - 1;
        rumble += (white - rumble) * deepest;
        roar += (white - roar) * deep;
        wash += (white - wash) * middling;
        if (i < 0) continue;

        let sound = rumble * 1.5 + roar * 0.12;
        for (const { at, level, back } of waves) {
            const t = ((i / sampleRate - at + surfSeconds * 1.5) % surfSeconds) - surfSeconds * 0.5;
            if (t < -4 || t > back * 4) continue;

            const gathering = t < 0 ? Math.exp(t / 1.1) : Math.exp(-t / 1.3);
            const falling = t < 0 ? 0 : Math.min(1, t / 0.12) * Math.exp(-t / 0.75);
            const drawing = t < 0.3 ? 0 : Math.min(1, (t - 0.3) / 1.1) * Math.exp(-(t - 0.3) / back);
            sound += level * (roar * 2.6 * gathering + wash * 1.5 * falling + (white - wash) * 0.13 * drawing);
        }
        samples[i] = sound * 0.5;
    }
    return samples;
};

/** The sea, coming in as it always has. */
const surf: BedMaker = (context, _noise, side) => {
    const samples = surfRound(context.sampleRate, 0x5ea0 + side);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    const out = gain(context, 0.5);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(out);
    source.start();
    return out;
};

/**
 * How each bed is made, how much of it reaches the reverb, and how it is heard: from somewhere in the world,
 * turning as the player turns (`'somewhere'`); from a place in the room; or, if it fills the air all around,
 * spread between the ears as wide as its `width`. The clubs' beat is made by `ClubBeat.ts` instead.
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
    machines: { make: machines, reverb: 0.7, heard: 'somewhere' },
    surf: { make: surf, reverb: 0.15, heard: { width: 0.9 } },
} as const satisfies Record<MadeBed, BedVoice>;

/** The beds made here: all but the clubs' beat. */
export type MadeBed = Exclude<SoundBed, 'techno'>;

type BedVoice = { make: BedMaker; reverb: number; heard: 'somewhere' | { from: SoundPlace } | { width: number } };

/**
 * A bed as it reaches the ears: one heard from somewhere or from a place is made once, to be placed there;
 * one all around is made once for each ear and spread to its width.
 */
export const makeBed = (context: BaseAudioContext, noise: NoiseBank, bed: MadeBed): AudioNode => {
    const { make, heard }: BedVoice = bedVoices[bed];
    if (typeof heard === 'string' || 'from' in heard) return make(context, noise, 1);
    return spread(context, make(context, noise, -1), make(context, noise, 1), heard.width);
};
