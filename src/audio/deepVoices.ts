import { smoothstep } from '../shared/math';
import { anyBetween } from '../shared/random';
import { filter, gain, type NoiseBank } from './soundBeds';
import type { Output } from './soundEvents';
import { leftOfSound, noiseAt } from './water';

/**
 * What is heard in the deep, below the end of the daylight: iron settling somewhere, and something that clicks. Nothing
 * says how far off either is.
 */

/** The depths, in metres, over which the deep comes to be heard, and the seconds between one sound of it and the next. */
const deepVoices = { from: 19, to: 38, every: [16, 46] } as const;

/** Notes a hull gives as it settles, over its lowest: none of them in tune with another. */
const hullNotes = [
    [1, 1],
    [1.47, 0.6],
    [2.09, 0.45],
    [2.76, 0.25],
    [4.13, 0.1],
] as const;

/** The plates of something iron giving a little under the weight of the water, a long way off. */
const settleIron = (context: BaseAudioContext, output: Output, noise: NoiseBank, level: number): void => {
    const pan = anyBetween(-0.8, 0.8);
    const root = anyBetween(82, 128);
    let at = context.currentTime;
    for (let plate = Math.round(anyBetween(1, 3)); plate > 0; plate--) {
        const seconds = anyBetween(1.8, 3.6);
        const sags = anyBetween(0.86, 0.95);
        const far = filter(context, 'lowpass', 620, 0.7);
        for (const [note, share] of hullNotes) {
            const voice = context.createOscillator();
            voice.frequency.setValueAtTime(root * note, at);
            voice.frequency.exponentialRampToValueAtTime(root * note * sags, at + seconds);
            const ring = gain(context, 0);
            ring.gain.setValueAtTime(0, at);
            ring.gain.linearRampToValueAtTime(share, at + 0.22);
            ring.gain.exponentialRampToValueAtTime(0.001, at + seconds / Math.sqrt(note));
            voice.connect(ring).connect(far);
            voice.start(at);
            voice.stop(at + seconds + 0.05);
        }
        // The scrape of one plate over another as it starts to go.
        const scrape = gain(context, 0);
        scrape.gain.setValueAtTime(0, at);
        scrape.gain.linearRampToValueAtTime(0.5, at + 0.16);
        scrape.gain.linearRampToValueAtTime(0, at + 0.7);
        noiseAt(context, noise.brown, at, 0.8)
            .connect(filter(context, 'bandpass', 240, 2))
            .connect(scrape)
            .connect(far);
        const loudness = gain(context, 0.05 * level);
        far.connect(loudness);
        output(loudness, 0, pan);
        at += seconds * anyBetween(0.45, 0.8);
    }
};

/** A run of clicks, closer and closer together, that stops dead. Each comes back once off whatever is out there. */
const clickAt = (context: BaseAudioContext, output: Output, noise: NoiseBank, level: number): void => {
    const pan = anyBetween(-0.8, 0.8);
    const pitch = anyBetween(900, 1500);
    const echo = anyBetween(0.24, 0.5);
    let at = context.currentTime + 0.05;
    let apart = anyBetween(0.34, 0.5);
    for (let click = Math.round(anyBetween(7, 16)); click > 0; click--) {
        for (const [late, share] of [
            [0, 1],
            [echo, 0.28],
        ]) {
            const snap = gain(context, 0);
            snap.gain.setValueAtTime(0.42 * level * share, at + late);
            snap.gain.exponentialRampToValueAtTime(0.0005, at + late + 0.028);
            noiseAt(context, noise.white, at + late, 0.04)
                .connect(filter(context, 'bandpass', late ? pitch * 0.6 : pitch, 3))
                .connect(snap);
            output(snap, 0, late ? -pan * 0.5 : pan);
        }
        at += apart;
        apart *= anyBetween(0.82, 0.92);
    }
};

/** Lets the deep be heard now and then, for as long as a listener is down in it. */
export class DeepVoices {
    private next = 0;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly output: Output,
    ) {}

    /** With the feet `depth` metres down in the sea, and 0 with the head out of it. */
    update(depth: number): void {
        const { context, noise, output } = this;
        const now = context.currentTime;
        const here = smoothstep(deepVoices.from, deepVoices.to, depth) * leftOfSound(depth);
        // Up out of the deep, or at the lip where nothing is heard: the first of it is a while in coming.
        if (here < 0.2) {
            this.next = now + anyBetween(...deepVoices.every);
            return;
        }
        if (now < this.next) return;

        this.next = now + anyBetween(...deepVoices.every);
        (Math.random() < 0.6 ? settleIron : clickAt)(context, output, noise, here);
    }
}
