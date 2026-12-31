import { SeededRandom } from '../shared/random';

/** A sound that is worked out sample by sample, and which. */
export type Round = { kind: 'machines' } | { kind: 'surf'; seed: number };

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
const surfRound = (sampleRate: number, seed: number): Float32Array<ArrayBuffer> => {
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

/** One round of a sound, whole. */
export const workOut = (round: Round, sampleRate: number): Float32Array<ArrayBuffer> =>
    round.kind === 'machines' ? machineRound(sampleRate) : surfRound(sampleRate, round.seed);
