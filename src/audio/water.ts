import { clamp } from '../shared/math';
import { filter, gain, loop, type NoiseBank, stereoLoop, sway } from './soundBeds';
import type { Output, Voice } from './soundEvents';

/**
 * The sound of water around someone wading. Real water is mostly two things: bubbles, each ringing at a pitch
 * that rises as it shrinks (Minnaert resonance, after van den Doel's bubble model), and water pushed aside,
 * a hiss that gurgles because it breaks up and closes back at random. Every voice here is built from those.
 */

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** `seconds` of `buffer` from a random point, starting at audio time `at`. */
const noiseAt = (context: BaseAudioContext, buffer: AudioBuffer, at: number, seconds: number) => {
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
    oscillator.frequency.exponentialRampToValueAtTime(sound.frequency * between(1.4, 2.3), at + seconds);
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
 * deeper, the leg mostly shoves water aside, a slower, lower slosh with less splashing.
 */
export const wadeStep = (
    context: BaseAudioContext,
    output: Output,
    noise: NoiseBank,
    { intensity, depth }: { intensity: number; depth: number },
): void => {
    const now = context.currentTime;
    const deep = clamp(depth / 0.9, 0, 1);
    const shallow = 1 - deep;
    const pan = between(-0.15, 0.15);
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
            frequency: between(550, 2400) * (1 - 0.3 * deep),
            level: between(0.02, 0.065) * intensity,
            pan: pan + between(-0.3, 0.3),
            reverb: 1.3,
        });
    }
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
            frequency: between(350, 1800),
            level: between(0.025, 0.07) * strength,
            pan: between(-0.5, 0.5),
            reverb: 1.4,
        });
    }
    // Spray raining back down: small, high drops a little later.
    const drops = Math.round(6 + 10 * strength);
    for (let i = 0; i < drops; i++) {
        bubble(context, output, now + between(0.25, 1.1), {
            frequency: between(1400, 3600),
            level: between(0.008, 0.025) * strength,
            pan: between(-0.7, 0.7),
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
            frequency: between(900, 2600),
            level: between(0.01, 0.03),
            pan: between(-0.4, 0.4),
            reverb: 1.6,
        });
    }
};

/** A drop falling into still water somewhere in the hall: one bright, rising plink. */
export const drip: Voice = (context, output) =>
    bubble(context, output, context.currentTime, {
        frequency: between(900, 1900),
        level: between(0.06, 0.11),
        pan: between(-0.8, 0.8),
        reverb: 2.5,
    });

/** Water slapping softly against a pool's edge and gurgling down its overflow. */
export const lap: Voice = (context, output, noise) => {
    const now = context.currentTime;
    const seconds = between(0.5, 1.1);
    rush(
        context,
        output,
        noise,
        {
            at: now,
            seconds,
            attack: seconds * 0.35,
            from: between(500, 800),
            to: 260,
            q: 1.1,
            level: between(0.1, 0.18),
        },
        { reverb: 1.5, pan: between(-0.8, 0.8) },
    );
    if (Math.random() < 0.6) {
        for (let i = 0; i < 3; i++) {
            bubble(context, output, now + seconds * between(0.3, 0.8), {
                frequency: between(400, 900),
                level: between(0.008, 0.02),
                pan: between(-0.8, 0.8),
                reverb: 2,
            });
        }
    }
};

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
        const moving = clamp(speed / 1.4, 0, 1.2);
        const swing = Math.abs(Math.sin(stride));
        const swishLevel = wading ? moving * (0.2 + 0.8 * swing ** 1.5) * (0.35 + 0.65 * deep) * 0.08 : 0;
        this.swish.gain.setTargetAtTime(swishLevel, now, 0.05);
        this.swishBand.frequency.setTargetAtTime((380 + 650 * swing) * (1.15 - 0.4 * clamp(deep, 0, 1)), now, 0.05);
        this.stir.gain.setTargetAtTime(wading ? (0.008 + 0.025 * moving) * (0.4 + 0.6 * deep) : 0, now, 0.3);

        this.muffle.frequency.setTargetAtTime(underwater ? 280 : 20000, now, underwater ? 0.04 : 0.15);
        this.underwaterBed.gain.setTargetAtTime(underwater ? 0.14 : 0, now, 0.08);
        if (underwater !== this.wasUnderwater) {
            this.wasUnderwater = underwater;
            if (underwater) this.plunge();
            else runoff(context, this.output, this.noise, 0.8);
        }
        if (underwater && now >= this.nextBubble) {
            bubble(context, this.clear, now, {
                frequency: between(250, 700),
                level: between(0.03, 0.08),
                pan: between(-0.6, 0.6),
            });
            this.nextBubble = now + between(0.15, 1.4);
        }
    }

    /** The head going under: a dull gulp and a rush of bubbles past the ears. */
    private plunge(): void {
        const { context } = this;
        const now = context.currentTime;
        for (let i = 0; i < 18; i++) {
            bubble(context, this.clear, now + Math.random() ** 1.4 * 0.7, {
                frequency: between(220, 900),
                level: between(0.03, 0.09),
                pan: between(-0.7, 0.7),
            });
        }
    }
}
