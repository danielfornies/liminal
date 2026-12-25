import { clamp, smoothstep } from '../shared/math';
import type { BasinFlow } from '../world/LockBasin';
import { filter, gain, loop, type NoiseBank, stereoLoop, sway } from './soundBeds';
import type { Output } from './soundEvents';
import { between, bubble, noiseAt } from './water';

/**
 * A lock at the bottom of the sea at work, heard from inside it: its pump, the water going down the drain or coming in by
 * the pipes, the last of it sucked through the grate, and its bolts going home.
 */

const lockSounds = {
    pump: 0.075,
    pours: { filling: 0.17, draining: 0.075 },
    /** Under this many metres the drain begins to draw air, and it is loudest at `most`. */
    gulps: { under: 0.75, most: 0.12, perSecond: 13 },
} as const;

/** What a lock is about, as far as it can be heard. */
export type LockHeard = {
    flow: BasinFlow;
    /** How deep its water stands, in metres. */
    depth: number;
    /** Whether its bolts are being thrown. */
    isBolting: boolean;
};

/** One bolt as wide as an arm going home in iron. */
const throwBolt = (context: BaseAudioContext, output: Output, noise: NoiseBank, at: number): void => {
    const root = between(64, 78);
    for (const [note, share, rings] of [
        [1, 1, 0.9],
        [2.76, 0.4, 0.55],
        [5.4, 0.22, 0.3],
        [8.9, 0.1, 0.16],
    ]) {
        const voice = context.createOscillator();
        voice.frequency.setValueAtTime(root * note, at);
        const level = gain(context, 0);
        level.gain.setValueAtTime(0, at);
        level.gain.linearRampToValueAtTime(0.2 * share, at + 0.003);
        level.gain.exponentialRampToValueAtTime(0.0001, at + rings);
        voice.connect(level);
        output(level, 1.2, between(-0.3, 0.3));
        voice.start(at);
        voice.stop(at + rings + 0.05);
    }
    const knock = gain(context, 0);
    knock.gain.setValueAtTime(0.3, at);
    knock.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    noiseAt(context, noise.white, at, 0.1)
        .connect(filter(context, 'bandpass', 900, 0.8))
        .connect(knock);
    output(knock, 1);
};

export class LockSound {
    private readonly pump: GainNode;
    private readonly pour: GainNode;
    private readonly pitch: BiquadFilterNode;
    private wasBolting = false;
    private nextGulp = 0;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly output: Output,
    ) {
        this.pump = gain(context, 0);
        const beat = gain(context, 0.6);
        for (const [hertz, share] of [
            [49, 1],
            [98.6, 0.45],
            [147.3, 0.16],
        ]) {
            const hum = context.createOscillator();
            hum.type = 'triangle';
            hum.frequency.value = hertz;
            hum.connect(gain(context, share)).connect(beat);
            hum.start();
        }
        loop(context, noise.brown)
            .connect(filter(context, 'bandpass', 190, 1.4))
            .connect(gain(context, 0.5))
            .connect(beat);
        sway(context, beat.gain, 7.3, 0.22);
        beat.connect(this.pump);
        output(this.pump, 0.5);

        this.pour = gain(context, 0);
        this.pitch = filter(context, 'bandpass', 700, 0.5);
        const breaking = gain(context, 0.75);
        stereoLoop(context, noise.white).connect(this.pitch).connect(breaking).connect(this.pour);
        loop(context, noise.brown)
            .connect(filter(context, 'lowpass', 11))
            .connect(gain(context, 9))
            .connect(breaking.gain);
        output(this.pour, 0.9);
    }

    /** Follows the lock the player is in each frame, or none. */
    update(lock?: LockHeard): void {
        const { context } = this;
        const now = context.currentTime;
        const flow = lock?.flow ?? 'still';
        const depth = lock?.depth ?? 0;
        const isBolting = lock?.isBolting ?? false;
        if (isBolting && !this.wasBolting)
            for (const [after, spread] of [
                [0.25, 0.05],
                [0.62, 0.08],
                [0.95, 0.06],
            ])
                throwBolt(context, this.output, this.noise, now + after + Math.random() * spread);
        this.wasBolting = isBolting;
        this.pump.gain.setTargetAtTime(flow === 'still' ? 0 : lockSounds.pump, now, flow === 'still' ? 0.7 : 0.35);

        const { draining, filling } = lockSounds.pours;
        const runs = flow === 'draining' ? draining * clamp(depth / 0.5, 0.05, 1) : flow === 'filling' ? filling : 0;
        this.pour.gain.setTargetAtTime(runs, now, 0.25);
        // A chamber sounds lower the more water it holds under what falls in, as a jug does as it fills the other way about.
        this.pitch.frequency.setTargetAtTime(flow === 'filling' ? 1500 - depth * 380 : 420 + depth * 120, now, 0.3);
        if (flow === 'draining') this.gulp(depth);
    }

    /** The drain drawing air down with the last of the water. */
    private gulp(depth: number): void {
        const { context } = this;
        const now = context.currentTime;
        const { under, most, perSecond } = lockSounds.gulps;
        const draws = smoothstep(under, most, depth) * clamp(depth / 0.04, 0, 1);
        if (draws <= 0 || now < this.nextGulp) return;

        this.nextGulp = now + between(0.4, 1.6) / (perSecond * draws);
        bubble(context, this.output, now, {
            frequency: between(130, 420) * (1 + (1 - draws) * 0.6),
            level: between(0.05, 0.14) * draws,
            pan: between(-0.25, 0.25),
        });
    }
}
