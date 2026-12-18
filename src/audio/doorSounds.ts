import type { DoorStyle } from '../types/doors';
import type { NoiseBank } from './soundBeds';
import { noiseBurst, type Output } from './soundEvents';

/** Where the door is from the listener: `pan` from -1 (left) to 1 (right), `level` falling off with distance. */
export type DoorPlacement = { pan: number; level: number };

/** How a kind of door sounds: what it is made of, how heavy it is, and whether its hinges complain. */
type DoorVoice = {
    /** The latch or the bar: a bright click's centre frequency. */
    latch: number;
    /** The hinges as it swings: a groan's pitch range and how often it groans at all; 0 for silent hinges. */
    creak: { pitch: [number, number]; band: number; odds: number };
    /** Air pushed by the leaf as it swings: louder for big light leaves. */
    swish: number;
    /** Coming to rest in the frame: the body's thump and its ring. */
    thump: { frequency: number; level: number };
    ring?: { frequency: number; q: number; seconds: number; level: number };
};

const voices: Record<DoorStyle, DoorVoice> = {
    panel: {
        latch: 2600,
        creak: { pitch: [150, 230], band: 900, odds: 0.55 },
        swish: 0.025,
        thump: { frequency: 85, level: 0.22 },
    },
    grand: {
        latch: 2200,
        creak: { pitch: [110, 170], band: 700, odds: 0.7 },
        swish: 0.035,
        thump: { frequency: 70, level: 0.26 },
    },
    flush: {
        latch: 3200,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.03,
        thump: { frequency: 110, level: 0.16 },
    },
    glass: {
        latch: 4200,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.04,
        thump: { frequency: 150, level: 0.08 },
        ring: { frequency: 3300, q: 14, seconds: 0.5, level: 0.05 },
    },
    metal: {
        latch: 1800,
        creak: { pitch: [380, 560], band: 2400, odds: 0.45 },
        swish: 0.02,
        thump: { frequency: 75, level: 0.24 },
        ring: { frequency: 1300, q: 8, seconds: 0.6, level: 0.07 },
    },
    sauna: {
        latch: 2400,
        creak: { pitch: [170, 250], band: 1100, odds: 0.35 },
        swish: 0.03,
        thump: { frequency: 120, level: 0.13 },
    },
    gate: {
        latch: 1500,
        creak: { pitch: [520, 760], band: 2900, odds: 0.85 },
        swish: 0,
        thump: { frequency: 95, level: 0.12 },
        ring: { frequency: 2100, q: 10, seconds: 0.9, level: 0.1 },
    },
    dream: {
        latch: 3000,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.05,
        thump: { frequency: 60, level: 0.1 },
    },
};

const between = ([low, high]: [number, number]) => low + Math.random() * (high - low);

/** The latch giving, or catching: two clicks close together. */
const latch = (context: AudioContext, output: Output, noise: NoiseBank, voice: DoorVoice, at: DoorPlacement) => {
    for (const [delay, scale] of [
        [0, 1],
        [0.045 + Math.random() * 0.02, 0.6],
    ]) {
        noiseBurst(context, output, noise, {
            frequency: voice.latch * (0.9 + Math.random() * 0.2) * scale,
            q: 5,
            seconds: 0.035,
            level: 0.14 * at.level,
            reverb: 1.2,
            pan: at.pan,
            delay,
        });
    }
};

/** The hinges groaning through the swing, wavering as the leaf's weight shifts. */
const creak = (context: AudioContext, output: Output, voice: DoorVoice, at: DoorPlacement, seconds: number) => {
    const { creak: hinge } = voice;
    if (hinge.odds === 0 || Math.random() > hinge.odds) return;

    const now = context.currentTime + 0.08;
    const pitch = between(hinge.pitch);
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(pitch, now);
    for (let step = 1; step <= 4; step++)
        oscillator.frequency.linearRampToValueAtTime(pitch * (0.85 + Math.random() * 0.35), now + (seconds * step) / 4);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = hinge.band;
    band.Q.value = 7;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.045 * at.level, now + seconds * 0.25);
    envelope.gain.linearRampToValueAtTime(0.025 * at.level, now + seconds * 0.7);
    envelope.gain.linearRampToValueAtTime(0, now + seconds);
    oscillator.connect(band).connect(envelope);
    output(envelope, 1.6, at.pan);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.05);
};

/** Air moving with the leaf. */
const swish = (context: AudioContext, output: Output, noise: NoiseBank, voice: DoorVoice, at: DoorPlacement) => {
    if (voice.swish === 0) return;

    const now = context.currentTime;
    const seconds = 0.7;
    const source = context.createBufferSource();
    source.buffer = noise.brown;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(voice.swish * at.level * 6, now + seconds * 0.4);
    envelope.gain.linearRampToValueAtTime(0, now + seconds);
    source.connect(filter).connect(envelope);
    output(envelope, 0.6, at.pan);
    source.start(now, Math.random() * (noise.brown.duration - seconds - 0.1), seconds + 0.05);
};

/** The leaf meeting the frame: a low thump through the floor and, for glass and steel, a ring. */
const thud = (context: AudioContext, output: Output, noise: NoiseBank, voice: DoorVoice, at: DoorPlacement) => {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(voice.thump.frequency * 1.4, now);
    oscillator.frequency.exponentialRampToValueAtTime(voice.thump.frequency * 0.6, now + 0.18);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(voice.thump.level * at.level, now + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    oscillator.connect(envelope);
    output(envelope, 2, at.pan);
    oscillator.start(now);
    oscillator.stop(now + 0.4);
    noiseBurst(context, output, noise, {
        frequency: voice.thump.frequency * 6,
        q: 1.2,
        seconds: 0.07,
        level: voice.thump.level * 0.6 * at.level,
        reverb: 2,
        pan: at.pan,
    });
    if (voice.ring)
        noiseBurst(context, output, noise, {
            ...voice.ring,
            level: voice.ring.level * at.level,
            reverb: 2,
            pan: at.pan,
        });
};

/**
 * A door being used, `kind` as {@link DoorEvent} names it: opening sounds the latch, then the swing and
 * perhaps the hinges; closing the swing; coming to rest shut, the thud and the latch catching.
 */
export const doorSound = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    style: DoorStyle,
    kind: 'open' | 'close' | 'shut',
    at: DoorPlacement,
    swingSeconds: number,
): void => {
    const voice = voices[style];
    if (kind === 'shut') {
        thud(context, output, noise, voice, at);
        latch(context, output, noise, voice, { ...at, level: at.level * 0.7 });
        return;
    }
    if (kind === 'open') latch(context, output, noise, voice, at);
    swish(context, output, noise, voice, at);
    creak(context, output, voice, at, swingSeconds * (0.6 + Math.random() * 0.4));
};
