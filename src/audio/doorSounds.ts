import type { DoorDeed, DoorMotion, DoorStyle } from '../types/doors';
import { within } from './musicChoice';
import type { NoiseBank } from './soundBeds';
import { noiseBurst, type Output, type Placement } from './soundEvents';

/** Where the door is from the listener. */
export type DoorPlacement = Placement;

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
    blast: {
        latch: 900,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.01,
        thump: { frequency: 45, level: 0.32 },
        ring: { frequency: 600, q: 6, seconds: 1.2, level: 0.08 },
    },
    boarded: {
        latch: 2000,
        creak: { pitch: [100, 160], band: 600, odds: 0.25 },
        swish: 0.03,
        thump: { frequency: 65, level: 0.25 },
    },
    bronze: {
        latch: 1600,
        creak: { pitch: [90, 140], band: 600, odds: 0.5 },
        swish: 0.03,
        thump: { frequency: 65, level: 0.28 },
        ring: { frequency: 900, q: 12, seconds: 1.4, level: 0.06 },
    },
    plank: {
        latch: 1400,
        creak: { pitch: [130, 220], band: 1000, odds: 0.8 },
        swish: 0.02,
        thump: { frequency: 90, level: 0.2 },
    },
    paling: {
        latch: 1300,
        creak: { pitch: [200, 320], band: 1200, odds: 0.6 },
        swish: 0,
        thump: { frequency: 110, level: 0.1 },
    },
    security: {
        latch: 2000,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.02,
        thump: { frequency: 70, level: 0.26 },
        ring: { frequency: 1100, q: 9, seconds: 0.5, level: 0.06 },
    },
    oak: {
        latch: 1300,
        creak: { pitch: [70, 120], band: 500, odds: 0.7 },
        swish: 0.03,
        thump: { frequency: 55, level: 0.3 },
        ring: { frequency: 700, q: 10, seconds: 1.1, level: 0.05 },
    },
    padded: {
        latch: 1600,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.03,
        thump: { frequency: 50, level: 0.18 },
    },
    porthole: {
        latch: 3000,
        creak: { pitch: [0, 0], band: 0, odds: 0 },
        swish: 0.035,
        thump: { frequency: 120, level: 0.14 },
    },
};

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
    const pitch = within(hinge.pitch, Math.random);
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
 * A leaf running in its track or its slot: a rumble of rollers (or of stone grinding, for a leaf sinking
 * into the floor) that swells as it gets going and fades as it slows, with a faint rattle of the leaf in
 * its guides.
 */
const run = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    voice: DoorVoice,
    motion: DoorMotion,
    at: DoorPlacement,
    seconds: number,
) => {
    const now = context.currentTime + 0.03;
    const sinking = motion === 'sink';
    const source = context.createBufferSource();
    source.buffer = noise.brown;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = sinking ? 1.4 : 2.2;
    const pitch = sinking ? 70 : voice.thump.frequency * 2.4;
    filter.frequency.setValueAtTime(pitch * 0.8, now);
    filter.frequency.linearRampToValueAtTime(pitch * 1.15, now + seconds * 0.5);
    filter.frequency.linearRampToValueAtTime(pitch * 0.85, now + seconds);
    const envelope = context.createGain();
    const loud = (sinking ? 0.5 : 0.32) * at.level;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(loud, now + seconds * 0.3);
    envelope.gain.linearRampToValueAtTime(loud * 0.8, now + seconds * 0.75);
    envelope.gain.linearRampToValueAtTime(0, now + seconds);
    source.connect(filter).connect(envelope);
    output(envelope, sinking ? 2.2 : 1.2, at.pan);
    const length = Math.min(seconds + 0.1, noise.brown.duration - 0.2);
    source.start(now, Math.random() * (noise.brown.duration - length - 0.1), length);
    for (let tick = 0; tick < 3; tick++)
        noiseBurst(context, output, noise, {
            frequency: voice.latch * 0.5 * (0.8 + Math.random() * 0.4),
            q: 6,
            seconds: 0.03,
            level: 0.04 * at.level,
            reverb: 1,
            pan: at.pan,
            delay: 0.03 + seconds * (0.15 + Math.random() * 0.7),
        });
};

/** Someone trying a locked door: the handle worked against its latch, and the leaf knocking in its frame at each tug (`doorMotion.rattle`). */
const rattle = (context: AudioContext, output: Output, noise: NoiseBank, voice: DoorVoice, at: DoorPlacement) => {
    for (const [delay, level] of [
        [0.13, 0.8],
        [0.26, 0.45],
        [0.49, 1],
        [0.62, 0.5],
        [0.81, 0.85],
        [0.94, 0.4],
    ]) {
        const jitter = delay + Math.random() * 0.02;
        noiseBurst(context, output, noise, {
            frequency: voice.latch * (0.75 + Math.random() * 0.2),
            q: 5,
            seconds: 0.03,
            level: 0.11 * level * at.level,
            reverb: 1.2,
            pan: at.pan,
            delay: jitter,
        });
        noiseBurst(context, output, noise, {
            frequency: voice.thump.frequency * 4,
            q: 1.4,
            seconds: 0.06,
            level: voice.thump.level * 0.55 * level * at.level,
            reverb: 1.6,
            pan: at.pan,
            delay: jitter + 0.012,
        });
    }
};

/** Which door is heard: what it is made of, and how it opens. */
export type DoorKind = { style: DoorStyle; motion: DoorMotion };

/**
 * A door being used. A swinging door: opening sounds the latch,
 * then the swing and perhaps the hinges; closing the swing; coming to rest shut, the thud and the latch
 * catching. A leaf that slides or sinks has no latch to give: it runs in its track, and meets its stop
 * more softly. A locked one rattles.
 */
export const doorSound = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    { style, motion }: DoorKind,
    kind: DoorDeed,
    at: DoorPlacement,
    seconds: number,
): void => {
    const voice = voices[style];
    if (kind === 'rattle') {
        rattle(context, output, noise, voice, at);
        return;
    }
    if (motion !== 'swing') {
        if (kind === 'shut') thud(context, output, noise, voice, { ...at, level: at.level * 0.55 });
        else run(context, output, noise, voice, motion, at, seconds);
        return;
    }
    if (kind === 'shut') {
        thud(context, output, noise, voice, at);
        latch(context, output, noise, voice, { ...at, level: at.level * 0.7 });
        return;
    }
    if (kind === 'open') latch(context, output, noise, voice, at);
    swish(context, output, noise, voice, at);
    creak(context, output, voice, at, seconds * (0.6 + Math.random() * 0.4));
};
