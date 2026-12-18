import type { NoiseBank } from './soundBeds';

/** Where a one-shot sound goes: dry to the master, `reverb` times as loud into the hall, panned by `pan`. */
export type Output = (node: AudioNode, reverb: number, pan?: number) => void;

export type Voice = (context: AudioContext, output: Output, noise: NoiseBank) => void;

const randomPan = () => Math.random() * 1.6 - 0.8;

/** A filtered burst of noise with a sharp attack: footsteps, ticks and crackles. */
export const noiseBurst = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    sound: { frequency: number; q: number; seconds: number; level: number; reverb?: number; pan?: number },
): void => {
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise.white;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = sound.frequency;
    band.Q.value = sound.q;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(sound.level, now + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + sound.seconds);
    source.connect(band).connect(envelope);
    output(envelope, sound.reverb ?? 1, sound.pan);
    source.start(now, Math.random() * (noise.white.duration - sound.seconds - 0.1), sound.seconds + 0.05);
};

/** A pitched blip falling in pitch: a drop of water landing in a pool. */
export const drip: Voice = (context, output) => {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(1400 + Math.random() * 600, now);
    oscillator.frequency.exponentialRampToValueAtTime(500, now + 0.08);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.1 + Math.random() * 0.05, now + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    oscillator.connect(envelope);
    output(envelope, 2.5, randomPan());
    oscillator.start(now);
    oscillator.stop(now + 0.15);
};

/** A single heavy drop on a sill or a car roof. */
export const rainTick: Voice = (context, output, noise) =>
    noiseBurst(context, output, noise, {
        frequency: 2500 + Math.random() * 3000,
        q: 2,
        seconds: 0.02,
        level: 0.03 + Math.random() * 0.03,
        reverb: 0.3,
        pan: randomPan(),
    });

/** A log or coal snapping in the stove. */
export const crackle: Voice = (context, output, noise) =>
    noiseBurst(context, output, noise, {
        frequency: 2000 + Math.random() * 4000,
        q: 0.9,
        seconds: 0.015 + Math.random() * 0.03,
        level: 0.06 + Math.random() * 0.12,
        reverb: 0.3,
        pan: Math.random() * 0.6 - 0.3,
    });

/** Something heavy falling shut far away: a low thump mostly heard through the hall. */
const distantThud: Voice = (context, output) => {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(70 + Math.random() * 30, now);
    oscillator.frequency.exponentialRampToValueAtTime(38, now + 0.4);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.09, now + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    oscillator.connect(envelope);
    output(envelope, 3, randomPan());
    oscillator.start(now);
    oscillator.stop(now + 0.75);
};

/** A long metal groan, like a pipe or a beam settling. */
const creak: Voice = (context, output) => {
    const now = context.currentTime;
    const seconds = 0.8 + Math.random() * 1.2;
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    const pitch = 120 + Math.random() * 120;
    oscillator.frequency.setValueAtTime(pitch, now);
    oscillator.frequency.linearRampToValueAtTime(pitch * (0.7 + Math.random() * 0.2), now + seconds);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 6;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.05, now + seconds * 0.3);
    envelope.gain.linearRampToValueAtTime(0, now + seconds);
    oscillator.connect(band).connect(envelope);
    output(envelope, 2.5, randomPan());
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.05);
};

/** Two or three knocks on a far door, then nothing. */
const knocks: Voice = (context, output, noise) => {
    const count = 2 + Math.floor(Math.random() * 2);
    const pan = randomPan();
    for (let knock = 0; knock < count; knock++) {
        setTimeout(
            () =>
                noiseBurst(context, output, noise, {
                    frequency: 320,
                    q: 3,
                    seconds: 0.09,
                    level: 0.12,
                    reverb: 3,
                    pan,
                }),
            knock * (300 + Math.random() * 120),
        );
    }
};

/** A metal clank, like a dropped tool or a grate. */
const clank: Voice = (context, output, noise) =>
    noiseBurst(context, output, noise, {
        frequency: 1800 + Math.random() * 1200,
        q: 9,
        seconds: 0.5,
        level: 0.08,
        reverb: 3,
        pan: randomPan(),
    });

/** The unexplained sounds a zone makes now and then. */
export const distantEvents: readonly Voice[] = [distantThud, creak, knocks, clank];
