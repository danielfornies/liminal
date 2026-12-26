import type { WaveManner } from '../design/greatWave';
import { clamp, lerp, smoothstep } from '../shared/math';
import { anyBetween } from '../shared/random';
import { filter, gain, loop, type NoiseBank, stereoLoop, sway } from './soundBeds';
import { noiseBurst, type Output, type Voice } from './soundEvents';

/**
 * The sound of water around someone wading. Real water is mostly two things: bubbles, each ringing at a pitch
 * that rises as it shrinks (Minnaert resonance, after van den Doel's bubble model), and water pushed aside,
 * a hiss that gurgles because it breaks up and closes back at random. Every voice here is built from those.
 */

/** `seconds` of `buffer` from a random point, starting at audio time `at`. */
export const noiseAt = (context: BaseAudioContext, buffer: AudioBuffer, at: number, seconds: number) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.start(at, Math.random() * Math.max(0, buffer.duration - seconds - 0.1), seconds + 0.05);
    return source;
};

/** Rises to `level` over `attack` seconds from `at`, then dies away by `at + seconds`. */
const envelope = (context: BaseAudioContext, at: number, attack: number, seconds: number, level: number) => {
    const node = context.createGain();
    node.gain.setValueAtTime(0.0001, at);
    node.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    return node;
};

/** A gain wobbling at random about `rate` times a second for `seconds` from `at`: water breaking up as it moves. */
const gurgle = (context: BaseAudioContext, at: number, seconds: number, rate = 30, depth = 0.7) => {
    const node = context.createGain();
    const curve = Float32Array.from({ length: Math.max(2, Math.ceil(seconds * rate)) }, () =>
        Math.max(0, 1 - depth * Math.random() ** 0.7),
    );
    node.gain.setValueCurveAtTime(curve, at, seconds);
    return node;
};

/** One bubble ringing as it forms: a sine rising in pitch, smaller bubbles higher and shorter. */
export const bubble = (
    context: BaseAudioContext,
    output: Output,
    at: number,
    sound: { frequency: number; level: number; pan?: number; reverb?: number },
): void => {
    const seconds = 0.018 + 30 / sound.frequency;
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(sound.frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(sound.frequency * anyBetween(1.4, 2.3), at + seconds);
    const level = envelope(context, at, 0.0015, seconds, sound.level);
    oscillator.connect(level);
    output(level, sound.reverb ?? 1, sound.pan);
    oscillator.start(at);
    oscillator.stop(at + seconds + 0.02);
};

/** Water rushing or sloshing: noise through a band sweeping from `from` to `to` Hz, gurgling as it goes. */
const rush = (
    context: BaseAudioContext,
    output: Output,
    noise: NoiseBank,
    sound: { at: number; seconds: number; attack: number; from: number; to: number; q: number; level: number },
    mix: { reverb: number; pan?: number },
) => {
    const { at, seconds } = sound;
    const band = filter(context, 'bandpass', sound.from, sound.q);
    band.frequency.setValueAtTime(sound.from, at);
    band.frequency.exponentialRampToValueAtTime(sound.to, at + seconds);
    const level = envelope(context, at, sound.attack, seconds, sound.level);
    noiseAt(context, noise.white, at, seconds)
        .connect(band)
        .connect(gurgle(context, at, seconds))
        .connect(level);
    output(level, mix.reverb, mix.pan);
};

/**
 * A step through water `depth` metres deep. In the shallows the foot slaps down and throws spray and droplets;
 * deeper, the leg mostly shoves water aside, a slower, lower slosh with less splashing. Unless the water is
 * over the knees, the foot rising for the next step brings water pouring off it. `loudness` scales it all, 1 when
 * it is heard alone.
 */
export const wadeStep = (
    context: BaseAudioContext,
    output: Output,
    noise: NoiseBank,
    { intensity: hardness, depth, loudness = 1 }: { intensity: number; depth: number; loudness?: number },
): void => {
    const now = context.currentTime;
    const intensity = hardness * loudness;
    const deep = clamp(depth / 0.9, 0, 1);
    const shallow = 1 - deep;
    const pan = anyBetween(-0.15, 0.15);
    // The sole smacking the surface, sharpest where the water is shallowest.
    if (shallow > 0.3)
        rush(
            context,
            output,
            noise,
            { at: now, seconds: 0.05, attack: 0.002, from: 2400, to: 800, q: 0.7, level: 0.22 * intensity * shallow },
            { reverb: 0.7, pan },
        );
    const sloshSeconds = 0.3 + 0.35 * deep;
    rush(
        context,
        output,
        noise,
        {
            at: now,
            seconds: sloshSeconds,
            attack: 0.03 + 0.07 * deep,
            from: 1100 - 450 * deep,
            to: 260 - 60 * deep,
            q: 0.8,
            level: (0.38 + 0.25 * deep) * intensity,
        },
        { reverb: 0.8, pan },
    );
    // Spray thrown up by the foot, mostly in the shallows.
    if (shallow > 0.15) {
        const spraySeconds = 0.1 + 0.12 * intensity;
        const spray = filter(context, 'highpass', 2400);
        const level = envelope(context, now + 0.008, 0.006, spraySeconds, 0.16 * intensity * shallow);
        noiseAt(context, noise.white, now + 0.008, spraySeconds)
            .connect(spray)
            .connect(gurgle(context, now + 0.008, spraySeconds, 60))
            .connect(level);
        output(level, 0.5, pan);
    }
    // Droplets falling back and the bubbles they trap, scattered over the next half second.
    const bubbles = Math.round((3 + 6 * intensity) * (0.5 + 0.5 * shallow));
    for (let i = 0; i < bubbles; i++) {
        bubble(context, output, now + 0.03 + Math.random() ** 1.6 * (0.25 + 0.3 * deep), {
            frequency: anyBetween(550, 2400) * (1 - 0.3 * deep),
            level: anyBetween(0.02, 0.065) * intensity,
            pan: pan + anyBetween(-0.3, 0.3),
            reverb: 1.3,
        });
    }
    if (deep < 0.65)
        pourOff(context, output, noise, { at: now + anyBetween(0.22, 0.32), amount: intensity * (1 - deep), pan });
};

/** Water streaming off a foot lifted clear of the surface, and the drops it sheds plinking back in. */
const pourOff = (
    context: BaseAudioContext,
    output: Output,
    noise: NoiseBank,
    { at, amount, pan }: { at: number; amount: number; pan: number },
): void => {
    const seconds = 0.18 + 0.12 * amount;
    rush(
        context,
        output,
        noise,
        { at, seconds, attack: 0.03, from: 1700, to: 1100, q: 0.6, level: 0.09 * amount },
        { reverb: 0.9, pan },
    );
    const drops = Math.round(2 + 3 * amount);
    for (let i = 0; i < drops; i++) {
        bubble(context, output, at + 0.05 + Math.random() * seconds * 1.3, {
            frequency: anyBetween(1100, 2800),
            level: anyBetween(0.012, 0.035) * amount,
            pan: pan + anyBetween(-0.2, 0.2),
            reverb: 1.3,
        });
    }
};

/** A step by a wet foot, `delay` seconds from now, the foot lifting again `lift` seconds after it lands. */
export type WetStep = {
    ground: 'hard' | 'soft' | 'loose';
    /** How wet the foot is, from 0 to 1. */
    wetness: number;
    intensity: number;
    /** How much water lies on the floor itself, from 0 to 1, as in a puddle. */
    puddle: number;
    level: number;
    pan: number;
    delay: number;
    lift: number;
    reverb: number;
};

/**
 * The wet sole meeting the ground. On a hard floor it slaps down, squeezing out the film of water under it, and
 * mostly comes away with a sticky peel; on carpet water squelches out of the pile and bubbles up through it; on
 * loose ground it packs down with a soft squelch.
 */
const wetSole = (context: AudioContext, output: Output, noise: NoiseBank, step: WetStep, at: number) => {
    const { wetness, intensity, pan, reverb } = step;
    const amount = wetness * step.level;
    const strength = amount * (0.4 + 0.7 * intensity);
    if (step.ground === 'hard') {
        const slap = { at, seconds: 0.045 + 0.035 * intensity, attack: 0.0015, from: 2800, to: 850, q: 0.7 };
        rush(context, output, noise, { ...slap, level: 0.17 * strength }, { reverb, pan });
        if (Math.random() > 0.4 + 0.5 * wetness) return;
        const peel = { at: at + step.lift, seconds: 0.035, attack: 0.004, from: 900, to: 3200, q: 1.5 };
        rush(context, output, noise, { ...peel, level: 0.07 * amount }, { reverb: reverb * 0.6, pan });
        return;
    }
    const soft = step.ground === 'soft';
    const squelch = soft
        ? { at: at + 0.01, seconds: 0.18, attack: 0.02, from: 560, to: 230, q: 0.9, level: 0.2 * strength }
        : { at: at + 0.01, seconds: 0.1, attack: 0.008, from: 900, to: 350, q: 0.9, level: 0.12 * strength };
    rush(context, output, noise, squelch, { reverb, pan });
    if (!soft) return;
    for (let i = 0; i < 1 + Math.round(3 * wetness); i++) {
        bubble(context, output, at + anyBetween(0.02, 0.15), {
            frequency: anyBetween(350, 800),
            level: anyBetween(0.008, 0.02) * amount,
            pan: pan + anyBetween(-0.1, 0.1),
            reverb: reverb * 0.6,
        });
    }
};

/** Droplets thrown up by a foot in a puddle falling back into it. */
const puddleDrops = (context: AudioContext, output: Output, step: WetStep, at: number) => {
    const { intensity, pan } = step;
    const thrown = step.puddle * step.level * (0.4 + 0.8 * intensity);
    for (let i = 0; i < Math.round(2 + 3 * intensity); i++) {
        bubble(context, output, at + 0.04 + Math.random() ** 1.5 * 0.3, {
            frequency: anyBetween(1200, 3200),
            level: anyBetween(0.01, 0.03) * thrown,
            pan: pan + anyBetween(-0.3, 0.3),
            reverb: 1.1,
        });
    }
};

/**
 * What a wet foot adds to a step: the wet sole meeting the ground (see `wetSole`), drops shed by the foot
 * ticking on the floor around it as it lifts, and in a puddle the drops it throws up.
 */
export const wetStep = (context: AudioContext, output: Output, noise: NoiseBank, step: WetStep): void => {
    const at = context.currentTime + step.delay;
    wetSole(context, output, noise, step, at);
    for (let i = 0; i < Math.round(Math.random() * 3 * step.wetness); i++) {
        noiseBurst(context, output, noise, {
            frequency: anyBetween(3000, 6500),
            q: 3,
            seconds: 0.008 + Math.random() * 0.01,
            level: anyBetween(0.008, 0.025) * step.wetness * step.level,
            reverb: step.reverb * 1.2,
            pan: step.pan + anyBetween(-0.25, 0.25),
            delay: step.delay + step.lift + Math.random() * 0.35,
        });
    }
    if (step.puddle > 0) puddleDrops(context, output, step, at);
};

/** Something breaking into the water with `strength` from about 0.3 to 1.5: a crash, a deep gulp, spray falling back. */
export const splash = (context: BaseAudioContext, output: Output, noise: NoiseBank, strength: number): void => {
    const now = context.currentTime;
    rush(
        context,
        output,
        noise,
        { at: now, seconds: 0.5 + 0.3 * strength, attack: 0.006, from: 3200, to: 500, q: 0.5, level: 0.5 * strength },
        { reverb: 1.4 },
    );
    rush(
        context,
        output,
        noise,
        { at: now + 0.02, seconds: 0.45, attack: 0.04, from: 420, to: 160, q: 0.9, level: 0.45 * strength },
        { reverb: 0.8 },
    );
    const bubbles = Math.round(10 + 14 * strength);
    for (let i = 0; i < bubbles; i++) {
        bubble(context, output, now + 0.02 + Math.random() ** 1.3 * 0.5, {
            frequency: anyBetween(350, 1800),
            level: anyBetween(0.025, 0.07) * strength,
            pan: anyBetween(-0.5, 0.5),
            reverb: 1.4,
        });
    }
    // Spray raining back down: small, high drops a little later.
    const drops = Math.round(6 + 10 * strength);
    for (let i = 0; i < drops; i++) {
        bubble(context, output, now + anyBetween(0.25, 1.1), {
            frequency: anyBetween(1400, 3600),
            level: anyBetween(0.008, 0.025) * strength,
            pan: anyBetween(-0.7, 0.7),
            reverb: 1.6,
        });
    }
};

/** Water running off legs and clothes after climbing out: a short trickle, then drops thinning out. */
export const runoff = (context: BaseAudioContext, output: Output, noise: NoiseBank, wetness: number): void => {
    const now = context.currentTime;
    const amount = clamp(wetness, 0.2, 1.5);
    const trickle = filter(context, 'bandpass', 2200, 0.7);
    const trickleSeconds = 0.5 + 0.6 * amount;
    const level = envelope(context, now, 0.05, trickleSeconds, 0.035 * amount);
    noiseAt(context, noise.white, now, trickleSeconds)
        .connect(trickle)
        .connect(gurgle(context, now, trickleSeconds, 45, 0.85))
        .connect(level);
    output(level, 1);
    const drops = Math.round(6 + 16 * amount);
    for (let i = 0; i < drops; i++) {
        bubble(context, output, now + Math.random() ** 1.8 * (1.5 + 1.5 * amount), {
            frequency: anyBetween(900, 2600),
            level: anyBetween(0.01, 0.03),
            pan: anyBetween(-0.4, 0.4),
            reverb: 1.6,
        });
    }
};

/** A drop falling into still water somewhere in the hall: one bright, rising plink. */
export const drip: Voice = (context, output) =>
    bubble(context, output, context.currentTime, {
        frequency: anyBetween(900, 1900),
        level: anyBetween(0.06, 0.11),
        pan: anyBetween(-0.8, 0.8),
        reverb: 2.5,
    });

/** Water slapping softly against a pool's edge and gurgling down its overflow. */
export const lap: Voice = (context, output, noise) => {
    const now = context.currentTime;
    const seconds = anyBetween(0.5, 1.1);
    rush(
        context,
        output,
        noise,
        {
            at: now,
            seconds,
            attack: seconds * 0.35,
            from: anyBetween(500, 800),
            to: 260,
            q: 1.1,
            level: anyBetween(0.1, 0.18),
        },
        { reverb: 1.5, pan: anyBetween(-0.8, 0.8) },
    );
    if (Math.random() < 0.6) {
        for (let i = 0; i < 3; i++) {
            bubble(context, output, now + seconds * anyBetween(0.3, 0.8), {
                frequency: anyBetween(400, 900),
                level: anyBetween(0.008, 0.02),
                pan: anyBetween(-0.8, 0.8),
                reverb: 2,
            });
        }
    }
};

/**
 * Something very large a long way down, heard through the water: a low note that sags and catches, its breath under it,
 * and the same again fainter from further off. `level` is about 1 for one going by.
 */
export const groan = (context: BaseAudioContext, output: Output, noise: NoiseBank, level: number): void => {
    const start = context.currentTime;
    const root = anyBetween(58, 76);
    for (const [late, share] of [
        [0, 1],
        [anyBetween(3.4, 5), 0.3],
    ]) {
        const at = start + late;
        const seconds = anyBetween(4.5, 7);
        const throat = filter(context, 'lowpass', 210, 2.2);
        throat.frequency.setValueAtTime(130, at);
        throat.frequency.linearRampToValueAtTime(240, at + seconds * 0.35);
        throat.frequency.linearRampToValueAtTime(95, at + seconds);
        for (const [detune, voice] of [
            [0, 1],
            [9, 0.6],
            [-1190, 0.8],
        ]) {
            const note = context.createOscillator();
            note.type = 'sawtooth';
            note.detune.value = detune;
            note.frequency.setValueAtTime(root * 0.86, at);
            note.frequency.linearRampToValueAtTime(root * 1.12, at + seconds * 0.3);
            note.frequency.exponentialRampToValueAtTime(root * 0.55, at + seconds);
            note.connect(gain(context, voice)).connect(throat);
            note.start(at);
            note.stop(at + seconds + 0.1);
        }
        noiseAt(context, noise.brown, at, seconds).connect(gain(context, 0.5)).connect(throat);
        const swell = gain(context, 0);
        swell.gain.setValueAtTime(0, at);
        swell.gain.linearRampToValueAtTime(0.09 * level * share, at + seconds * 0.4);
        swell.gain.linearRampToValueAtTime(0, at + seconds);
        throat.connect(swell);
        output(swell, 0, anyBetween(-0.5, 0.5));
    }
};

/**
 * How loud the great wave is at its nearest, how long it takes to be noticed, in seconds, and the least change heard. Its
 * `crest` is heard falling the plainer the nearer it is, from a level far off to one close by. The `note` some of them hum is a
 * few tones, each with its level, so close together that they beat.
 */
export const farWaveSound = {
    level: 0.34,
    seconds: 9,
    least: 0.004,
    crest: [0.03, 0.14],
    note: {
        level: 0.045,
        tones: [
            [82.4, 1],
            [82.61, 0.9],
            [123.5, 0.22],
            [164.9, 0.16],
        ],
    },
} as const;

/**
 * A wave hundreds of metres high, kilometres of it, always breaking and never here: less a sound than a weight in the
 * air, that heaves slowly and never quite repeats.
 */
export class FarWave {
    private readonly weight: GainNode;
    private readonly crest: GainNode;
    private readonly note: GainNode;
    private told = 0;
    private sound?: WaveManner['sound'];

    constructor(
        private readonly context: AudioContext,
        noise: NoiseBank,
        output: Output,
    ) {
        this.weight = gain(context, 0);
        this.note = gain(context, 0);
        const hum = gain(context, 0.6);
        for (const [hertz, level] of farWaveSound.note.tones) {
            const tone = context.createOscillator();
            tone.frequency.value = hertz;
            tone.connect(gain(context, level)).connect(hum);
            tone.start();
        }
        hum.connect(this.note);
        sway(context, hum.gain, 0.031, 0.3);
        output(this.note, 0.4);
        const heave = gain(context, 0.75);
        const depth = filter(context, 'lowpass', 74, 0.9);
        loop(context, noise.brown).connect(depth).connect(heave).connect(this.weight);
        this.crest = gain(context, farWaveSound.crest[0]);
        stereoLoop(context, noise.brown)
            .connect(filter(context, 'bandpass', 240, 0.6))
            .connect(this.crest)
            .connect(heave);
        sway(context, heave.gain, 0.047, 0.2);
        sway(context, heave.gain, 0.019, 0.12);
        sway(context, depth.frequency, 0.031, 16);
        output(this.weight, 0);
    }

    /** Follows how near the wave seems to be to coming, from 0 to 1, and its `sound`. Called every frame; says if it changed. */
    update(dread: number, sound: WaveManner['sound']): boolean {
        const isAlike = sound === this.sound && Math.abs(dread - this.told) < farWaveSound.least;
        if (isAlike && (dread > 0 || this.told === 0)) return false;

        this.told = dread;
        this.sound = sound;
        const { level, seconds, crest, note } = farWaveSound;
        const now = this.context.currentTime;
        this.weight.gain.setTargetAtTime(level * sound.weight * dread ** 1.3, now, seconds / 3);
        const falling = lerp(...crest, smoothstep(0.4, 1, dread)) * sound.crest;
        this.crest.gain.setTargetAtTime(falling, now, seconds / 3);
        this.note.gain.setTargetAtTime(note.level * sound.note * dread, now, seconds / 3);
        return true;
    }
}

/**
 * What the depth does to the ear, from just under (`from` metres) to the lip of the abyss (`to`): the world above is
 * dulled to nothing (`cutoff`, in hertz), the water presses louder, and breath rises less and less often. At the bottom
 * of the deep, over the depths of `hush`, the sound itself gives out.
 */
const deepWater = {
    from: 1.5,
    to: 15,
    cutoff: [280, 70],
    pressure: [0.14, 0.26],
    groans: [28, 80],
    hush: [68, 79],
} as const;

/** How much sound is left in the water at a depth, from 1 to next to nothing by the lip of the deep's abyss. */
export const leftOfSound = (depth: number): number => 1 - 0.85 * smoothstep(...deepWater.hush, depth);

/** What the engine knows of the player each frame. */
export type WadingState = {
    /** Feet below the surface, in metres; 0 out of the water. */
    depth: number;
    /** Metres a second. */
    speed: number;
    /** Walking phase in radians; legs swing through the water between multiples of pi. */
    stride: number;
    underwater: boolean;
};

/**
 * The continuous sound of being in water: legs swishing through it in time with the stride, water stirring
 * close around the body, and, with the head under, the world above dulled to a murmur and only the water heard.
 */
export class WadingSound {
    private readonly swish: GainNode;
    private readonly swishBand: BiquadFilterNode;
    private readonly stir: GainNode;
    private readonly underwaterBed: GainNode;
    private wasUnderwater = false;
    private nextBubble = 0;
    private nextGroan = 0;

    /**
     * `muffle` sits between the mix and the speakers; `clear` goes straight to the speakers, for what is heard
     * through the water itself.
     */
    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly output: Output,
        private readonly muffle: BiquadFilterNode,
        private readonly clear: Output,
    ) {
        // Legs pushing through water: a band of noise breaking up at random, its loudness and pitch following the swing.
        // Slow brown noise wobbles its gain; it keeps only about a quarter of its swing below 14 Hz, hence the boost.
        this.swish = gain(context, 0);
        this.swishBand = filter(context, 'bandpass', 600, 1.1);
        const breakup = gain(context, 0.7);
        stereoLoop(context, noise.white).connect(this.swishBand).connect(breakup).connect(this.swish);
        loop(context, noise.brown)
            .connect(filter(context, 'lowpass', 14))
            .connect(gain(context, 9))
            .connect(breakup.gain);
        output(this.swish, 0.5);

        // Water stirring and lapping close around the body even standing still.
        this.stir = gain(context, 0);
        const stirBand = filter(context, 'bandpass', 420, 0.9);
        const stirBreakup = gain(context, 0.6);
        stereoLoop(context, noise.white).connect(stirBand).connect(stirBreakup).connect(this.stir);
        loop(context, noise.brown)
            .connect(filter(context, 'lowpass', 6))
            .connect(gain(context, 15))
            .connect(stirBreakup.gain);
        sway(context, stirBand.frequency, 0.4, 120);
        output(this.stir, 0.6);

        // Under the surface: a low pressure rumble heard through the water.
        this.underwaterBed = gain(context, 0);
        loop(context, noise.brown)
            .connect(filter(context, 'lowpass', 170))
            .connect(this.underwaterBed);
        sway(context, this.underwaterBed.gain, 0.2, 0.04);
        clear(this.underwaterBed, 0);
    }

    update({ depth, speed, stride, underwater }: WadingState): void {
        const { context } = this;
        const now = context.currentTime;
        const wading = depth > 0;
        const deep = clamp(depth / 0.9, 0, 1.3);
        const moving = clamp(speed / 1.1, 0, 1.2);
        const swing = Math.abs(Math.sin(stride));
        const swishLevel = wading ? moving * (0.2 + 0.8 * swing ** 1.5) * (0.35 + 0.65 * deep) * 0.08 : 0;
        this.swish.gain.setTargetAtTime(swishLevel, now, 0.05);
        this.swishBand.frequency.setTargetAtTime((380 + 650 * swing) * (1.15 - 0.4 * clamp(deep, 0, 1)), now, 0.05);
        this.stir.gain.setTargetAtTime(wading ? (0.008 + 0.025 * moving) * (0.4 + 0.6 * deep) : 0, now, 0.3);

        const down = smoothstep(deepWater.from, deepWater.to, depth);
        const left = leftOfSound(depth);
        const cutoff = lerp(...deepWater.cutoff, down);
        this.muffle.frequency.setTargetAtTime(underwater ? cutoff : 20000, now, underwater ? 0.04 : 0.15);
        this.underwaterBed.gain.setTargetAtTime(underwater ? lerp(...deepWater.pressure, down) * left : 0, now, 0.08);
        if (underwater !== this.wasUnderwater) {
            this.wasUnderwater = underwater;
            if (underwater) this.plunge();
            else runoff(context, this.output, this.noise, 0.8);
        }
        if (underwater && now >= this.nextBubble) {
            bubble(context, this.clear, now, {
                frequency: anyBetween(250, 700),
                level: anyBetween(0.03, 0.08),
                pan: anyBetween(-0.6, 0.6),
            });
            this.nextBubble = now + (anyBetween(0.15, 1.4) * (1 + 5 * down)) / left;
        }
        if (!underwater || down < 0.25) this.nextGroan = now + anyBetween(...deepWater.groans);
        else if (now >= this.nextGroan) this.groan(0.35 * down * left);
    }

    /** Lets something far down be heard, unless it was a moment ago. */
    groan(level: number): void {
        this.nextGroan = this.context.currentTime + anyBetween(...deepWater.groans);
        groan(this.context, this.clear, this.noise, level);
    }

    /** The head going under: a dull gulp and a rush of bubbles past the ears. */
    private plunge(): void {
        const { context } = this;
        const now = context.currentTime;
        for (let i = 0; i < 18; i++) {
            bubble(context, this.clear, now + Math.random() ** 1.4 * 0.7, {
                frequency: anyBetween(220, 900),
                level: anyBetween(0.03, 0.09),
                pan: anyBetween(-0.7, 0.7),
            });
        }
    }
}
