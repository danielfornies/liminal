import { heartbeatsUnder, waveFallConfig } from '../design/waveFall';
import { lerp, smoothstep } from '../shared/math';
import { anyBetween } from '../shared/random';
import { filter, gain, loop, type NoiseBank, stereoLoop, sway } from './soundBeds';
import { type Output, thump } from './soundEvents';
import { bubble, noiseAt } from './water';

/**
 * How the great wave is heard by whoever it comes down on (`design/waveFall.ts`): a weight that is felt more than heard, the
 * air tearing before it, and its crest. It is the loudest thing there is, and just before it strikes it is quiet.
 */
const sounds = {
    /** How loud each part of it is over the beach, and as its crest shuts. */
    weight: [0.5, 1],
    tear: [0.09, 0.5],
    crest: [0.02, 0.24],
    /** What is left of it in the quiet, and the thin note in the ears that is left then. */
    hushed: 0.012,
    ears: 0.02,
    blow: 1.5,
    under: 0.85,
    bubbles: 110,
} as const;

export class WaveUpon {
    private readonly heard: AudioNode;
    private readonly all: GainNode;
    private readonly weight: GainNode;
    private readonly tear: GainNode;
    private readonly crest: GainNode;
    private readonly ears: GainNode;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
    ) {
        const press = context.createDynamicsCompressor();
        press.threshold.value = -9;
        press.ratio.value = 12;
        press.attack.value = 0.003;
        press.release.value = 0.25;
        press.connect(gain(context, 0.72)).connect(context.destination);
        this.heard = press;
        this.all = gain(context, 1);
        this.all.connect(press);
        this.weight = gain(context, 0);
        const heave = gain(context, 0.85);
        sway(context, heave.gain, 0.7, 0.15);
        loop(context, noise.brown)
            .connect(filter(context, 'lowpass', 95, 1.1))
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
        heave.connect(this.weight).connect(this.all);
        this.tear = gain(context, 0);
        const air = filter(context, 'bandpass', 520, 0.45);
        sway(context, air.frequency, 0.9, 160);
        stereoLoop(context, noise.white).connect(air).connect(this.tear).connect(this.all);
        this.crest = gain(context, 0);
        stereoLoop(context, noise.white)
            .connect(filter(context, 'highpass', 2600))
            .connect(this.crest)
            .connect(this.all);
        this.ears = gain(context, 0);
        const note = context.createOscillator();
        note.frequency.value = 5240;
        note.connect(this.ears).connect(press);
        note.start();
    }

    /** Follows it in: how far it has come, how far its crest has come down, each from 0 to 1, and whether it is about to strike. */
    follow(come: number, closes: number, isQuiet: boolean): void {
        const now = this.context.currentTime;
        const near = smoothstep(0.15, 1, come) ** 2;
        const part = ([over, shut]: readonly [number, number]) => lerp(over * near, shut, closes ** 1.6);
        this.weight.gain.setTargetAtTime(part(sounds.weight), now, 0.25);
        this.tear.gain.setTargetAtTime(part(sounds.tear), now, 0.25);
        this.crest.gain.setTargetAtTime(part(sounds.crest), now, 0.25);
        this.all.gain.setTargetAtTime(isQuiet ? sounds.hushed : 1, now, isQuiet ? 0.05 : 0.2);
        this.ears.gain.setTargetAtTime(isQuiet ? sounds.ears : 0, now, isQuiet ? 0.12 : 0.4);
    }

    /** It strikes, and has them under it for as long as it does. Nothing else is heard after that. */
    strike(): void {
        const { context } = this;
        const { under } = waveFallConfig;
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
        thump(context, into, { frequency: 34, seconds: 3.2, level: 1.2 });
        thump(context, into, { frequency: 58, seconds: 1.4, level: 1 });
        for (const delay of [0.38, 0.9, 1.7]) thump(context, into, { frequency: 46, seconds: 0.7, level: 0.7, delay });
        this.roll(now, under);
        for (let left = sounds.bubbles; left > 0; left--)
            bubble(context, into, now + 0.3 + (under - 3) * Math.random() ** 1.9, {
                frequency: anyBetween(170, 900),
                level: anyBetween(0.02, 0.09),
                pan: anyBetween(-0.8, 0.8),
            });
        for (const at of heartbeatsUnder) {
            const level = lerp(0.95, 0.5, at / under);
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

    /** All of it landing at once: every pitch there is, closing down to the lowest as the water shuts over their ears. */
    private blow(now: number): void {
        const { context, noise } = this;
        const over = filter(context, 'lowpass', 11000);
        over.frequency.setValueAtTime(11000, now + 0.12);
        over.frequency.exponentialRampToValueAtTime(150, now + 1.5);
        const level = gain(context, 0);
        level.gain.linearRampToValueAtTime(sounds.blow, now + 0.006);
        level.gain.setValueAtTime(sounds.blow, now + 0.3);
        level.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
        noiseAt(context, noise.white, now, 1.85).connect(over);
        noiseAt(context, noise.brown, now, 3).connect(gain(context, 2)).connect(over);
        over.connect(level).connect(this.heard);
    }

    /** The water rolling them over, slower and further off until it is only dark. */
    private roll(now: number, seconds: number): void {
        const { context, noise } = this;
        const dull = filter(context, 'lowpass', 210, 1.4);
        dull.frequency.setValueAtTime(260, now);
        dull.frequency.exponentialRampToValueAtTime(60, now + seconds);
        const turns = gain(context, 0.7);
        sway(context, turns.gain, 0.55, 0.3);
        const level = gain(context, 0);
        level.gain.linearRampToValueAtTime(sounds.under, now + 0.5);
        level.gain.linearRampToValueAtTime(sounds.under * 0.55, now + seconds - 2);
        level.gain.linearRampToValueAtTime(0, now + seconds - 0.3);
        const source = loop(context, noise.brown);
        source.connect(dull).connect(turns).connect(level).connect(this.heard);
        source.stop(now + seconds);
    }
}
