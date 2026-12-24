import type { Variation } from '../design/reactions';
import type { NoiseBank } from './soundBeds';
import { noiseBurst, type Output, thump } from './soundEvents';

/**
 * The sounds of uneasy moments: breath at the shoulder, whispering, knocks on the wall beside you,
 * someone running far off, a door slammed, and a swell of low drone and heartbeat that cuts to nothing.
 * Each plays once, placed by `pan` (-1 left to 1 right).
 */

/** How a voice or a knock is changed from how it usually sounds. */
export type SoundChange = Omit<Variation, 'side'>;

const unchanged: SoundChange = { far: 0.5, slow: 1, extra: 0 };

/** How much louder a sound is, and how much more of the room is in it, for how far off it comes from. */
const heardFrom = (far: number) => ({ loud: 1.3 - 0.6 * far, room: 0.5 + far });

const randomBetween = (low: number, high: number) => low + Math.random() * (high - low);

/** Two or three slow breaths, close by: in through the nose, out through the mouth. */
export const breath = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    pan: number,
    { far, slow, extra } = unchanged,
): void => {
    const { loud, room } = heardFrom(far);
    const count = (Math.random() < 0.5 ? 2 : 3) + extra;
    let delay = 0;
    for (let index = 0; index < count; index++) {
        const inhale = randomBetween(1, 1.4) * slow;
        noiseBurst(context, output, noise, {
            frequency: randomBetween(1300, 1700),
            q: 0.9,
            seconds: inhale,
            attack: inhale * 0.7,
            level: 0.05 * loud,
            reverb: 0.15 * room,
            pan,
            delay,
        });
        const exhale = randomBetween(1.3, 1.8) * slow;
        noiseBurst(context, output, noise, {
            frequency: randomBetween(600, 800),
            q: 0.7,
            seconds: exhale,
            attack: exhale * 0.25,
            level: 0.07 * loud,
            reverb: 0.15 * room,
            pan,
            delay: delay + inhale + 0.15,
        });
        delay += inhale + exhale + randomBetween(0.6, 1.4) * slow;
    }
};

/** One long sigh let out behind someone: a short breath in, and a slow one out, falling as it goes. */
export const sigh = (context: AudioContext, output: Output, noise: NoiseBank, level: number): void => {
    const inhale = randomBetween(0.6, 0.8);
    noiseBurst(context, output, noise, {
        frequency: randomBetween(1300, 1600),
        q: 0.9,
        seconds: inhale,
        attack: inhale * 0.7,
        level: 0.12 * level,
        reverb: 0.4,
    });
    for (const [frequency, share, after] of [
        [900, 1, 0],
        [560, 0.8, 0.35],
    ])
        noiseBurst(context, output, noise, {
            frequency: frequency * randomBetween(0.93, 1.07),
            q: 0.8,
            seconds: randomBetween(1.5, 1.8),
            attack: 0.35,
            level: 0.34 * share * level,
            reverb: 0.5,
            delay: inhale + 0.12 + after,
        });
};

/** A whisper too low to make out: hissed consonants and murmured vowels, close at one side. */
export const whisper = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    pan: number,
    { far, slow, extra } = unchanged,
): void => {
    const { loud, room } = heardFrom(far);
    const syllables = Math.floor(randomBetween(9, 16)) + 3 * extra;
    let delay = 0;
    for (let index = 0; index < syllables; index++) {
        const hiss = Math.random() < 0.45;
        const seconds = (hiss ? randomBetween(0.05, 0.14) : randomBetween(0.08, 0.2)) * slow;
        noiseBurst(context, output, noise, {
            frequency: hiss ? randomBetween(3500, 6000) : randomBetween(700, 1500),
            q: hiss ? 3 : 6,
            seconds,
            attack: seconds * 0.4,
            level: (hiss ? 0.03 : 0.045) * loud,
            reverb: 0.3 * room,
            pan: pan + randomBetween(-0.05, 0.05),
            delay,
        });
        delay += seconds + randomBetween(0.02, 0.12) + (Math.random() < 0.15 ? 0.35 : 0);
    }
};

/** Knocks on the wall right beside you, usually three, flat and dry. */
export const knockBeside = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    pan: number,
    { far, slow, extra } = unchanged,
): void => {
    const { loud, room } = heardFrom(far);
    const gap = randomBetween(0.32, 0.5) * slow;
    const count = 3 + extra;
    for (let knock = 0; knock < count; knock++) {
        const delay = knock * gap + (knock === count - 1 ? randomBetween(0.2, 0.5) : 0);
        noiseBurst(context, output, noise, {
            frequency: 260,
            q: 2.5,
            seconds: 0.11,
            level: 0.2 * loud,
            reverb: 0.5 * room,
            pan,
            delay,
        });
        thump(context, output, {
            frequency: 70,
            seconds: 0.12,
            level: 0.08 * loud,
            reverb: 0.5 * room,
            pan,
            delay,
        });
    }
};

/** Someone running, far off, from one side across to the other, and then not. */
export const runner = (context: AudioContext, output: Output, noise: NoiseBank, from: number): void => {
    const steps = Math.floor(randomBetween(7, 11));
    const interval = randomBetween(0.16, 0.21);
    for (let step = 0; step < steps; step++) {
        const t = step / (steps - 1);
        const pan = from * (1 - 2 * t) * 0.85;
        const delay = step * interval;
        noiseBurst(context, output, noise, {
            frequency: randomBetween(1200, 1800),
            q: 1.4,
            seconds: 0.04,
            level: 0.05 * Math.sin(Math.PI * (0.2 + 0.6 * t)),
            reverb: 3.5,
            pan,
            delay,
        });
        thump(context, output, { frequency: 90, seconds: 0.07, level: 0.025, reverb: 3, pan, delay });
    }
};

/** A lamp dying: the clunk of its switchgear, a tick of cooling glass after it. `level` is how loud it arrives. */
export const lampDying = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    { pan, level }: { pan: number; level: number },
): void => {
    thump(context, output, { frequency: 78, seconds: 0.16, level: 0.3 * level, reverb: 1.6, pan });
    noiseBurst(context, output, noise, { frequency: 900, q: 2, seconds: 0.05, level: 0.32 * level, reverb: 2, pan });
    noiseBurst(context, output, noise, {
        frequency: randomBetween(3200, 4600),
        q: 8,
        seconds: 0.03,
        level: 0.07 * level,
        pan,
        delay: randomBetween(0.12, 0.3),
    });
};

/** A door slammed somewhere, the hall ringing with it. */
export const slam = (context: AudioContext, output: Output, noise: NoiseBank, pan: number, near: number): void => {
    thump(context, output, { frequency: 55, seconds: 0.5, level: 0.12 * near + 0.05, reverb: 3, pan });
    noiseBurst(context, output, noise, {
        frequency: 380,
        q: 0.8,
        seconds: 0.35,
        level: 0.12 * near + 0.04,
        reverb: 3.5,
        pan,
    });
};

/**
 * A swell over `seconds`: a low drone rising with a heartbeat quickening under it, then cut off dead, as
 * if whatever was coming has stopped right behind you.
 */
export const swell = (context: AudioContext, output: Output, seconds: number): void => {
    const now = context.currentTime;
    const end = now + seconds;
    const level = context.createGain();
    level.gain.setValueAtTime(0.0001, now);
    level.gain.exponentialRampToValueAtTime(0.09, end - 0.05);
    level.gain.setValueAtTime(0.09, end - 0.05);
    level.gain.linearRampToValueAtTime(0, end);
    for (const [frequency, type] of [
        [41, 'sine'],
        [61.5, 'sine'],
        [82.4, 'triangle'],
    ] as const) {
        const oscillator = context.createOscillator();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, now);
        // Pulled flat a little as it rises, sour against the others.
        oscillator.frequency.linearRampToValueAtTime(frequency * 0.985, end);
        oscillator.connect(level);
        oscillator.start(now);
        oscillator.stop(end + 0.05);
    }
    output(level, 0.6);
    // The heart, from a resting beat to a racing one.
    let at = 0.6;
    while (at < seconds - 0.4) {
        const progress = at / seconds;
        const beat = 60 / (58 + 50 * progress);
        const loud = 0.03 + 0.12 * progress;
        thump(context, output, { frequency: 48, seconds: 0.16, level: loud, reverb: 0.2, delay: at });
        thump(context, output, { frequency: 44, seconds: 0.14, level: loud * 0.7, reverb: 0.2, delay: at + 0.22 });
        at += beat;
    }
};

/** A thin ringing in the ears, rising out of the silence and holding for `seconds`. */
export const ringing = (context: AudioContext, output: Output, seconds: number): void => {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.frequency.value = randomBetween(6800, 7600);
    const level = context.createGain();
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(0.0045, now + Math.min(2.5, seconds * 0.4));
    level.gain.setValueAtTime(0.0045, now + seconds - 1);
    level.gain.linearRampToValueAtTime(0, now + seconds);
    oscillator.connect(level);
    output(level, 0);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.05);
};
