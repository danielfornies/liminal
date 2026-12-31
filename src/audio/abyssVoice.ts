import type { SampleId } from '../design/sampleLibrary';
import { lerp } from '../shared/math';
import { anyBetween } from '../shared/random';
import { filter, gain } from './soundBeds';
import { type Output, type PassingSounds, thump } from './soundEvents';

/** One playing of a recording: how much it is slowed, how loud, and how many seconds late. */
type Layer = { id: SampleId; rate: number; level: number; late?: number };

/**
 * What lives in the abyss, as it is heard through the water. All of it is recorded, and slowed until it belongs to
 * something that size.
 *
 * - `cry` is how it is heard from far off: something torn, falling, and then a slow ticking in the quiet after it. `roar`
 *   is what is in that cry as well by the time they stand at the lip.
 * - `throat` clicks close by, once, and then there is nothing.
 * - `comes` is heard as it does, bones and all as its jaws part, cut off as they shut. `carries` comes after that, in the
 *   dark.
 */
const abyssSounds = {
    cry: [
        { id: 'shriek-falling', rate: 0.6, level: 1.3 },
        { id: 'roar-sea', rate: 0.42, level: 0.7, late: 0.6 },
        { id: 'chitter-backwards', rate: 0.27, level: 0.8, late: 12.5 },
    ],
    roar: [
        { id: 'squeal-pig', rate: 0.42, level: 1.2 },
        { id: 'roar-sea', rate: 0.6, level: 1.1 },
        { id: 'squeal-pig', rate: 0.27, level: 1.1, late: 7.4 },
    ],
    throat: [
        { id: 'clicks-throat', rate: 0.55, level: 1 },
        { id: 'chitter-backwards', rate: 0.4, level: 0.9, late: 1.2 },
    ],
    comes: [
        { id: 'roar-sea', rate: 0.8, level: 1.3 },
        { id: 'squeal-pig', rate: 0.6, level: 1.1 },
        { id: 'shriek-falling', rate: 0.9, level: 0.9, late: 0.8 },
        { id: 'cracks-sinew', rate: 0.75, level: 1.9, late: 1.6 },
    ],
    carries: [
        { id: 'undertow-rush', rate: 0.8, level: 0.9 },
        { id: 'undertow-rush', rate: 0.5, level: 0.8, late: 1.1 },
        { id: 'roar-sea', rate: 0.27, level: 0.6, late: 0.8 },
        { id: 'cracks-sinew', rate: 0.5, level: 1, late: 0.6 },
    ],
    /** The band left of it by the water, in hertz, at the lip and where it is first heard, and how much of it is echo. */
    hertz: [3200, 440],
    echo: [0.3, 1.1],
    /** How loud its call is where it is first heard, against at the lip. */
    faintest: 0.3,
    /** How much of a recording is left by its end: each breaks out, and dies away. */
    dies: 0.12,
    /** The longest any of it lasts, in seconds. */
    longest: 32,
} as const satisfies Record<string, unknown>;

export class AbyssVoice {
    /** Holds the loudest of it short of breaking up. */
    private readonly held: AudioNode;
    private madeEcho?: AudioNode;

    constructor(
        private readonly context: AudioContext,
        /** Straight to the ears, for what is heard through the water itself. */
        private readonly output: Output,
        /** Makes the deep's own echo, long and dark, which takes a while: not before it is wanted. */
        private readonly makeEcho: () => AudioNode,
        private readonly passing: PassingSounds,
        private readonly recording: (id: SampleId) => AudioBuffer | undefined,
    ) {
        const press = context.createDynamicsCompressor();
        press.threshold.value = -8;
        press.knee.value = 6;
        press.ratio.value = 14;
        press.attack.value = 0.002;
        press.release.value = 0.2;
        // A browser makes up for what it presses down; this takes that back.
        press.connect(gain(context, 0.62)).connect(context.destination);
        this.held = press;
    }

    /** Asks for all it is heard by, so that none of it is late. */
    prepare(): void {
        this.madeEcho ??= this.makeEcho();
        const { cry, roar, throat, comes, carries } = abyssSounds;
        for (const { id } of [...cry, ...roar, ...throat, ...comes, ...carries]) this.recording(id);
    }

    /** It calls from `bearing`, `far` off from 0 at the lip to 1 where it is first heard. */
    call(bearing: number, far: number): void {
        const into = this.from(bearing, far);
        const loud = lerp(1, abyssSounds.faintest, far);
        for (const layer of abyssSounds.cry) this.play(layer, into, loud);
        // The nearer it is, the more throat there is in it.
        const bared = Math.max(0, 1 - far * 2.2);
        if (bared > 0) for (const layer of abyssSounds.roar) this.play(layer, into, bared);
    }

    /** Something clicks in its throat, right out in front of them. */
    click(bearing: number): void {
        const into = this.from(bearing, 0.08);
        for (const layer of abyssSounds.throat) this.play(layer, into, 1);
    }

    /** It comes from `bearing`, louder and louder, until its jaws shut after `seconds`. */
    strike(bearing: number, seconds: number): void {
        const { context } = this;
        const now = context.currentTime;
        const swell = gain(context, 0);
        swell.gain.setValueAtTime(0.12, now);
        swell.gain.exponentialRampToValueAtTime(0.5, now + seconds * 0.6);
        swell.gain.exponentialRampToValueAtTime(0.9, now + seconds - 0.05);
        swell.gain.linearRampToValueAtTime(0, now + seconds + 0.04);
        swell.connect(this.from(bearing, 0));
        for (const layer of abyssSounds.comes) this.play(layer, swell, 1);
        const jaws = { frequency: 38, seconds: 0.9, level: 0.6, reverb: 0, delay: seconds - 0.03 };
        thump(context, this.output, jaws);
        thump(context, this.output, { ...jaws, frequency: 61, seconds: 0.35, level: 0.45 });
    }

    /** They are carried off through the water in the dark, for `seconds`. */
    carry(seconds: number): void {
        const { context } = this;
        const now = context.currentTime;
        const all = gain(context, 1);
        all.gain.setValueAtTime(1, now + seconds * 0.55);
        all.gain.linearRampToValueAtTime(0, now + seconds + 0.8);
        all.connect(filter(context, 'lowpass', 1400)).connect(this.from(Math.PI, 0.2));
        for (const layer of abyssSounds.carries) this.play(layer, all, 1);
        // Shaken, twice, by what has hold of them.
        for (const delay of [0.7, 1.05, 1.9])
            thump(context, this.output, { frequency: 47, seconds: 0.5, level: 0.7, reverb: 0, delay });
    }

    /** Where to play what is heard from `bearing`, `far` off through the water. */
    private from(bearing: number, far: number): AudioNode {
        const { context } = this;
        const { hertz, echo, longest } = abyssSounds;
        const dull = filter(context, 'lowpass', hertz[0] * (hertz[1] / hertz[0]) ** far);
        const dry = gain(context, 1 - 0.55 * far);
        dull.connect(dry)
            .connect(this.passing.place(bearing, -0.25, longest))
            .connect(this.held);
        dull.connect(gain(context, lerp(...echo, far))).connect((this.madeEcho ??= this.makeEcho()));
        return dull;
    }

    private play({ id, rate, level, late = 0 }: Layer, into: AudioNode, loud: number): void {
        const { context } = this;
        const buffer = this.recording(id);
        if (!buffer) return;

        const source = context.createBufferSource();
        source.buffer = buffer;
        const pitch = rate * anyBetween(0.93, 1.05);
        const at = context.currentTime + late;
        source.playbackRate.setValueAtTime(pitch, at);
        source.playbackRate.linearRampToValueAtTime(pitch * 0.86, at + buffer.duration / pitch);
        const breath = gain(context, level * loud);
        breath.gain.setValueAtTime(level * loud, at + (buffer.duration / pitch) * 0.2);
        breath.gain.exponentialRampToValueAtTime(level * loud * abyssSounds.dies, at + buffer.duration / pitch);
        source.connect(breath).connect(into);
        source.start(at);
    }
}
