import { currentUnder, heartbeatsUnder, waveFallConfig } from '../design/waveFall';
import { lerp, smoothstep } from '../shared/math';
import { anyBetween } from '../shared/random';
import { filter, gain, loop, type NoiseBank, stereoLoop, sway } from './soundBeds';
import { type Output, thump } from './soundEvents';
import type { ThunderDistance } from './thunderRecordings';
import { bubble, noiseAt } from './water';

/**
 * How the great wave is heard by whoever it comes down on (`design/waveFall.ts`): the ground, a weight that is felt more than
 * heard, the air tearing before it, everything that can rattle, and then the water off its crest, thundering. It is the
 * loudest thing there is.
 */
const sounds = {
    /** How loud each part of it is over the beach, and as its crest shuts. */
    weight: [0.5, 0.75],
    tear: [0.09, 0.3],
    crest: [0.02, 0.12],
    rattle: [0.05, 0.16],
    /** How loud the water falling round them is, once it is all there is. */
    pour: 0.55,
    /** What is left of it in the moment before it strikes, and the thin note in the ears that is left then. */
    hushed: 0.03,
    ears: 0.02,
    blow: 2.6,
    under: 1,
    bubbles: 170,
    /** Seconds between one peal and the next as its crest comes down, at first and at last. */
    peals: [1.3, 0.42],
} as const;

/** What it is doing, as far as it can be heard: see `world/WaveFalling.ts`. */
export type WaveHeard = { closes: number; pours: number; isQuiet: boolean };

type Part = 'weight' | 'tear' | 'crest' | 'rattle' | 'pour';

export class WaveUpon {
    /** Everything of it goes through here, pressed together and never past what a speaker can bear. */
    private readonly heard: AudioNode;
    private readonly all: GainNode;
    private readonly parts: Record<Part, GainNode>;
    private readonly ears: GainNode;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        /** A recording of thunder, once any has loaded. */
        private readonly thunder: (distance: ThunderDistance) => AudioBuffer | undefined,
    ) {
        this.heard = this.pressed();
        this.all = gain(context, 1);
        this.all.connect(this.heard);
        const part = (sounding: AudioNode): GainNode => {
            const level = gain(context, 0);
            sounding.connect(level).connect(this.all);
            return level;
        };
        this.parts = {
            weight: part(this.ground()),
            tear: part(this.air()),
            crest: part(stereoLoop(context, noise.white).connect(filter(context, 'highpass', 2600))),
            rattle: part(this.rattling()),
            pour: part(this.pouring()),
        };
        this.ears = gain(context, 0);
        const note = context.createOscillator();
        note.frequency.value = 5240;
        note.connect(this.ears).connect(this.heard);
        note.start();
    }

    private pressed(): AudioNode {
        const { context } = this;
        const press = context.createDynamicsCompressor();
        press.threshold.value = -12;
        press.ratio.value = 10;
        press.attack.value = 0.004;
        press.release.value = 0.3;
        const held = context.createWaveShaper();
        held.curve = Float32Array.from({ length: 1025 }, (_, index) => Math.tanh((index / 512 - 1) * 1.5) * 0.92);
        press.connect(gain(context, 0.7)).connect(held).connect(context.destination);
        return press;
    }

    /** The ground going, under everything: too low for a small speaker, but for the growl laid on it. */
    private ground(): AudioNode {
        const { context, noise } = this;
        const heave = gain(context, 0.8);
        sway(context, heave.gain, 0.7, 0.2);
        sway(context, heave.gain, 5.3, 0.16);
        loop(context, noise.brown)
            .connect(filter(context, 'lowpass', 95, 1.1))
            .connect(heave);
        const growl = gain(context, 0.5);
        sway(context, growl.gain, 11.3, 0.4);
        loop(context, noise.brown)
            .connect(filter(context, 'bandpass', 190, 1.2))
            .connect(growl)
            .connect(heave);
        for (const [hertz, level] of [
            [29, 0.5],
            [30.7, 0.5],
            [43.5, 0.25],
        ]) {
            const tone = context.createOscillator();
            tone.frequency.value = hertz;
            tone.connect(gain(context, level)).connect(heave);
            tone.start();
        }
        return heave;
    }

    private air(): AudioNode {
        const { context, noise } = this;
        const band = filter(context, 'bandpass', 520, 0.45);
        sway(context, band.frequency, 0.9, 160);
        return stereoLoop(context, noise.white).connect(band);
    }

    /** Panes, planks and roofs, shaken as fast as the ground trembles. */
    private rattling(): AudioNode {
        const { context, noise } = this;
        const all = gain(context, 1);
        for (const [hertz, rate] of [
            [1250, 11.3],
            [2300, 14.9],
            [640, 7.9],
        ]) {
            const shaken = gain(context, 0);
            sway(context, shaken.gain, rate, 0.8);
            loop(context, noise.white)
                .connect(filter(context, 'bandpass', hertz, 7))
                .connect(shaken)
                .connect(all);
        }
        return all;
    }

    /** Tons of water landing on every side of them. */
    private pouring(): AudioNode {
        const { context, noise } = this;
        const all = gain(context, 0.85);
        sway(context, all.gain, 2.7, 0.15);
        stereoLoop(context, noise.white)
            .connect(filter(context, 'lowpass', 3800, 0.4))
            .connect(gain(context, 0.3))
            .connect(all);
        stereoLoop(context, noise.brown)
            .connect(filter(context, 'bandpass', 170, 0.5))
            .connect(gain(context, 2))
            .connect(all);
        return all;
    }

    /** Follows it in: how far it has come, from 0 to 1, and what it is doing. */
    follow(come: number, { closes, pours, isQuiet }: WaveHeard): void {
        const now = this.context.currentTime;
        const near = smoothstep(0.1, 1, come) ** 2;
        const { weight, tear, crest, rattle, pour } = this.parts;
        const loud = ([over, shut]: readonly [number, number]) => lerp(over * near, shut, Math.max(pours, closes ** 3));
        for (const [part, level] of [
            [weight, loud(sounds.weight)],
            [tear, loud(sounds.tear)],
            [crest, loud(sounds.crest)],
            [rattle, loud(sounds.rattle)],
            [pour, sounds.pour * pours ** 1.4],
        ] as const)
            part.gain.setTargetAtTime(level, now, 0.25);
        this.all.gain.setTargetAtTime(isQuiet ? sounds.hushed : 1, now, isQuiet ? 0.035 : 0.2);
        this.ears.gain.setTargetAtTime(isQuiet ? sounds.ears : 0, now, isQuiet ? 0.05 : 0.4);
    }

    /** Its crest comes down in peal after peal, each nearer and sooner than the last, and half way through that it lands. */
    fall(): void {
        const { breaks, quiet, throws } = waveFallConfig;
        this.land(throws.at * breaks, 1);
        const last = breaks - quiet - 0.2;
        for (let at = 0; at < last; ) {
            const through = at / last;
            this.peal(at, lerp(0.35, 0.75, through), anyBetween(0.5, 0.72), this.all, through > 0.35 ? 'near' : 'far');
            at += lerp(sounds.peals[0], sounds.peals[1], through) * anyBetween(0.8, 1.2);
        }
    }

    /** So much water meets the ground after `delay` seconds: a blow that is felt, and all the thunder there is over it. */
    land(delay: number, loud: number): void {
        const { context } = this;
        const into: Output = (node) => node.connect(this.all);
        thump(context, into, { frequency: 31, seconds: 2.8, level: 1.5 * loud, delay });
        thump(context, into, { frequency: 52, seconds: 1.3, level: 1.1 * loud, delay: delay + 0.04 });
        for (const [after, rate, distance] of [
            [0, 0.5, 'near'],
            [0.12, 0.38, 'near'],
            [0.5, 0.45, 'far'],
        ] as const)
            this.peal(delay + after, 1.3 * loud, rate, this.all, distance);
    }

    /** One recording of thunder, slowed until it belongs to something larger than a storm. */
    private peal(delay: number, loud: number, rate: number, into: AudioNode, distance: ThunderDistance): void {
        const { context } = this;
        const buffer = this.thunder(distance);
        if (!buffer) return;

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(gain(context, loud)).connect(into);
        source.start(context.currentTime + delay);
    }

    /** It strikes, and has them under it for as long as it does. Nothing else is heard after that. */
    strike(): void {
        const { context } = this;
        const { under, knocks } = waveFallConfig;
        const now = context.currentTime;
        for (const { gain: part } of [this.all, this.ears]) {
            part.cancelScheduledValues(now);
            part.setTargetAtTime(0, now, 0.02);
        }
        const into: Output = (node, _echo, pan = 0) => {
            const panner = context.createStereoPanner();
            panner.pan.value = pan;
            node.connect(panner).connect(this.heard);
        };
        this.blow(now);
        thump(context, into, { frequency: 34, seconds: 3.6, level: 1.4 });
        thump(context, into, { frequency: 58, seconds: 1.6, level: 1.1 });
        this.roll(now, under);
        for (const at of knocks) this.knock(into, at, 1 - (0.55 * at) / under);
        for (let left = sounds.bubbles; left > 0; left--)
            bubble(context, into, now + 0.3 + (under - 3) * Math.random() ** 1.9, {
                frequency: anyBetween(170, 900),
                level: anyBetween(0.02, 0.09),
                pan: anyBetween(-0.8, 0.8),
            });
        for (const at of heartbeatsUnder) {
            const level = lerp(0.8, 0.55, at / under) * smoothstep(1, 4, at);
            thump(context, into, { frequency: 45, seconds: 0.2, level, delay: at });
            thump(context, into, { frequency: 40, seconds: 0.18, level: level * 0.65, delay: at + 0.19 });
        }
        const failing = gain(context, 0);
        failing.gain.setValueAtTime(0, now + under * 0.35);
        failing.gain.linearRampToValueAtTime(0.03, now + under - 1.2);
        failing.gain.linearRampToValueAtTime(0, now + under - 0.4);
        const ringing = context.createOscillator();
        ringing.frequency.value = 5240;
        ringing.connect(failing).connect(this.heard);
        ringing.start(now);
        ringing.stop(now + under);
    }

    /**
     * All of it landing at once, and going on landing: every pitch there is, with thunder in it, closing down to the lowest
     * as the water shuts over their ears.
     */
    private blow(now: number): void {
        const { context, noise } = this;
        const over = filter(context, 'lowpass', 12000);
        over.frequency.setValueAtTime(12000, now + 0.5);
        over.frequency.exponentialRampToValueAtTime(420, now + 2.4);
        over.frequency.exponentialRampToValueAtTime(110, now + 6);
        const level = gain(context, 0);
        level.gain.linearRampToValueAtTime(1, now + 0.006);
        level.gain.setValueAtTime(1, now + 0.9);
        level.gain.exponentialRampToValueAtTime(0.28, now + 3);
        level.gain.exponentialRampToValueAtTime(0.001, now + 7);
        over.connect(level).connect(this.heard);
        const [hiss, body] = [loop(context, noise.white), loop(context, noise.brown)];
        hiss.connect(gain(context, 0.55)).connect(over);
        const beaten = gain(context, sounds.blow);
        sway(context, beaten.gain, 6.7, 0.7);
        body.connect(beaten).connect(over);
        for (const source of [hiss, body]) source.stop(now + 7.1);
        for (const [delay, rate, loud, distance] of [
            [0, 0.62, 1.6, 'near'],
            [0.05, 0.42, 1.5, 'near'],
            [0.7, 0.5, 1.2, 'near'],
            [0.2, 0.55, 1.3, 'far'],
        ] as const)
            this.peal(delay, loud, rate, over, distance);
    }

    /** Something it took with it runs into them, or into something else close by. */
    private knock(into: Output, delay: number, loud: number): void {
        const { context, noise } = this;
        const pan = anyBetween(-0.7, 0.7);
        thump(context, into, { frequency: anyBetween(70, 105), seconds: 0.35, level: 0.95 * loud, delay, pan });
        const at = context.currentTime + delay;
        const level = gain(context, 0);
        level.gain.setValueAtTime(0, at);
        level.gain.linearRampToValueAtTime(0.9 * loud, at + 0.004);
        level.gain.exponentialRampToValueAtTime(0.001, at + anyBetween(0.14, 0.3));
        noiseAt(context, noise.white, at, 0.32)
            .connect(filter(context, 'bandpass', anyBetween(260, 620), 3))
            .connect(level);
        into(level, 0, pan);
    }

    /** The water rolling them over in surges, slower and further off until it is only dark. */
    private roll(now: number, seconds: number): void {
        const { context, noise } = this;
        const dull = filter(context, 'lowpass', 340, 1.3);
        dull.frequency.setValueAtTime(420, now);
        dull.frequency.exponentialRampToValueAtTime(70, now + seconds);
        const turns = gain(context, 0.65);
        // It dies away as the water stops, and comes on again as it draws back.
        const runs = gain(context, 1);
        const steps = Math.round(seconds * 5);
        runs.gain.setValueCurveAtTime(
            Float32Array.from({ length: steps }, (_, index) => {
                const pace = Math.abs(currentUnder((index / steps) * seconds));
                return lerp(0.22, 1, Math.min(1, pace * 1.7));
            }),
            now,
            seconds,
        );
        sway(context, turns.gain, 0.55, 0.3);
        sway(context, turns.gain, 1.7, 0.2);
        const level = gain(context, 0);
        level.gain.linearRampToValueAtTime(sounds.under, now + 0.5);
        level.gain.linearRampToValueAtTime(sounds.under * 0.5, now + seconds - 2);
        level.gain.linearRampToValueAtTime(0, now + seconds - 0.3);
        const source = stereoLoop(context, noise.brown);
        source.connect(dull).connect(turns).connect(runs).connect(level).connect(this.heard);
    }
}
