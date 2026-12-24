import { loopPadding, type SampleId } from '../design/sampleLibrary';
import { clamp, lerp } from '../shared/math';
import type { Beast } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { filter, gain, type NoiseBank } from './soundBeds';
import { aroundTheHead, type Heard, noiseBurst, type Output, thump, turnAround } from './soundEvents';

/** One playing of a recording: how much it is slowed, and how loud. */
type Layer = { rate: number; level: number };

/** What a beast is heard by. */
type Voice = {
    /**
     * What it keeps up all the while it comes: a looping recording, played once for each of `rates`, which are how it
     * is slowed when stopped and at its fastest. `level` is how loud it all is, stopped and at its fastest, and
     * `nearing` how many times as loud right before the player.
     */
    keeps: { id: SampleId; rates: readonly Vec2[]; level: Vec2; nearing: number };
    /** What it cries now and then as it comes, every so many seconds, all `layers` at once. */
    cries?: { id: SampleId; every: Vec2; layers: readonly Layer[] };
    /** What it leaps with, all at once. */
    leaps: readonly (Layer & { id: SampleId })[];
};

const voices: Record<Beast, Voice> = {
    /** Dogs, slowed until they are something bigger. */
    wolf: {
        keeps: { id: 'growl-wolf', rates: [[0.5, 0.78]], level: [0.1, 1.5], nearing: 1 },
        leaps: [
            { id: 'attack-wolf', rate: 0.82, level: 1.25 },
            { id: 'snarl-wolf', rate: 0.68, level: 1.1 },
        ],
    },
    /** A chant in two voices, one far under the other, and the bleat of a goat brought down to a groan. */
    goat: {
        keeps: {
            id: 'chant-goat',
            rates: [
                [0.5, 0.74],
                [0.33, 0.47],
            ],
            level: [0.09, 0.75],
            nearing: 1.4,
        },
        cries: {
            id: 'bleat-goat',
            every: [2.4, 4.6],
            layers: [
                { rate: 0.46, level: 0.65 },
                { rate: 0.31, level: 0.55 },
            ],
        },
        leaps: [
            { id: 'bleat-goat', rate: 0.78, level: 1.1 },
            { id: 'bleat-goat', rate: 0.5, level: 0.9 },
            { id: 'roar-goat', rate: 0.85, level: 1.1 },
        ],
    },
};

const shared = {
    /** Stone grinding on stone as it comes to a stop, and the band of it. */
    grind: { level: 0.5, hertz: 170 },
    /** Seconds what it keeps up takes to follow it, and to die away. */
    follow: 0.18,
    dies: 0.5,
    /** The dullness of what is far off, against close by, as a lowpass in hertz. */
    brightness: [700, 5200],
    reverb: 0.25,
    /** It cries only while it goes at least this hard, from 0 to 1. */
    criesFrom: 0.2,
    /** A hoof of stone set down: a low thump, with a little of the ground in it. */
    hoof: { level: 0.95, hertz: 41, seconds: 0.36, ground: { level: 0.2, hertz: 150 } },
} as const;

/** What of a beast is sounding while it hunts. */
type Sounding = {
    keeping: readonly AudioBufferSourceNode[];
    grind: AudioBufferSourceNode;
    level: GainNode;
    grinding: GainNode;
    crying: GainNode;
    dull: BiquadFilterNode;
    panner: PannerNode;
    nextCry: number;
};

/** How it is heard now: where from, how hard it goes, how hard it is stopping and how near it is, each from 0 to 1. */
export type HeardBeast = { at: Heard; effort: number; slowing: number; nearness: number };

const between = ([from, to]: Vec2): number => lerp(from, to, Math.random());

/**
 * A beast that hunts, as it is heard: a voice from where it stands that sinks as it slows, into stone grinding to a
 * stop, and what it leaps with. The wolf's paws make no sound, and the goat's hooves a low thump each.
 */
export class BeastVoice {
    private readonly voice: Voice;
    private sounding?: Sounding;

    constructor(
        kind: Beast,
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly output: Output,
        /** A recording, once it has loaded; the first asking starts the load. */
        private readonly recording: (id: SampleId) => AudioBuffer | undefined,
    ) {
        this.voice = voices[kind];
    }

    /** Sounds as `heard` has it, or falls silent. Called every frame while it hunts. */
    follow(heard: HeardBeast | undefined): void {
        const { context, voice } = this;
        if (!heard) {
            this.fallSilent();
            return;
        }
        // Asked for early, so that they have loaded by the time it leaps.
        for (const { id } of voice.leaps) this.recording(id);
        const { at, effort, slowing, nearness } = heard;
        const sounding = (this.sounding ??= this.start(at));
        if (!sounding) return;

        const now = context.currentTime;
        const { grind, brightness, follow, criesFrom } = shared;
        const { rates, level, nearing } = voice.keeps;
        const loud = at.level * lerp(...level, effort) * lerp(1, nearing, nearness);
        sounding.level.gain.setTargetAtTime(loud, now, follow);
        sounding.keeping.forEach(({ playbackRate }, index) => {
            playbackRate.setTargetAtTime(lerp(...rates[index], effort), now, follow);
        });
        sounding.grinding.gain.setTargetAtTime(at.level * grind.level * slowing * clamp(effort * 3, 0, 1), now, 0.06);
        sounding.dull.frequency.setTargetAtTime(lerp(...brightness, clamp(at.level * 1.6, 0, 1)), now, follow);
        turnAround(sounding.panner, at.bearing);
        const { cries } = voice;
        if (!cries || now < sounding.nextCry || effort < criesFrom) return;

        sounding.nextCry = now + between(cries.every);
        for (const layer of cries.layers) this.cry(cries.id, layer, sounding.crying, at.level);
    }

    /** A hoof set down where it stands, `weight` of it from 0 to 1 and over. */
    tread({ bearing, level }: Heard, weight: number): void {
        const { context, noise } = this;
        const out = this.from(bearing);
        const { hertz, seconds, ground, level: hardest } = shared.hoof;
        const loud = hardest * level * weight;
        thump(context, out, { frequency: hertz, seconds, level: loud, reverb: 0.2 });
        noiseBurst(context, out, noise, {
            frequency: ground.hertz,
            q: 0.7,
            seconds: 0.1,
            level: loud * ground.level,
            reverb: 0.2,
        });
    }

    /** It leaps: its cry in the player's face, cut off dead after `seconds`. */
    maul({ bearing }: Heard, seconds: number): void {
        const { context } = this;
        const out = this.from(bearing);
        const now = context.currentTime;
        for (const { id, rate, level: loud } of this.voice.leaps) {
            const buffer = this.recording(id);
            if (!buffer) continue;

            const source = context.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = rate;
            const level = gain(context, loud);
            level.gain.setValueAtTime(loud, now + seconds - 0.06);
            level.gain.linearRampToValueAtTime(0, now + seconds);
            source.connect(level);
            out(level, 0.1);
            source.start(now);
            source.stop(now + seconds);
        }
        thump(context, out, { frequency: 46, seconds: 0.5, level: 1, reverb: 0.1, delay: 0.24 });
    }

    /** Heard from `bearing`, however the player turns meanwhile: each is over in a moment. */
    private from(bearing: number): Output {
        return (node, reverb) => {
            const panner = aroundTheHead(this.context, bearing);
            node.connect(panner);
            this.output(panner, reverb);
        };
    }

    /** One cry into `into`, which places it, never quite at the same pitch twice. */
    private cry(id: SampleId, { rate, level }: Layer, into: AudioNode, loud: number): void {
        const { context } = this;
        const buffer = this.recording(id);
        if (!buffer) return;

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate * between([0.94, 1.05]);
        source.connect(gain(context, level * loud)).connect(into);
        source.start();
    }

    private start(at: Heard): Sounding | undefined {
        const { context, noise, voice } = this;
        const { id, rates } = voice.keeps;
        const buffer = this.recording(id);
        if (voice.cries) this.recording(voice.cries.id);
        if (!buffer) return undefined;

        const level = gain(context, 0);
        const grinding = gain(context, 0);
        const crying = gain(context, 1);
        const dull = filter(context, 'lowpass', shared.brightness[0]);
        const panner = aroundTheHead(context, at.bearing);
        const from = loopPadding + Math.random() * (buffer.duration - 2 * loopPadding);
        const keeping = rates.map(([slowest]) => {
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.loopStart = loopPadding;
            source.loopEnd = buffer.duration - loopPadding;
            source.playbackRate.value = slowest;
            source.connect(level);
            source.start(0, from);
            return source;
        });
        const grind = context.createBufferSource();
        grind.buffer = noise.brown;
        grind.loop = true;
        level.connect(dull);
        crying.connect(dull);
        grind
            .connect(filter(context, 'bandpass', shared.grind.hertz, 1.4))
            .connect(grinding)
            .connect(dull);
        dull.connect(panner);
        this.output(panner, shared.reverb);
        grind.start();
        return { keeping, grind, level, grinding, crying, dull, panner, nextCry: context.currentTime + 1 };
    }

    private fallSilent(): void {
        const { sounding, context } = this;
        if (!sounding) return;

        this.sounding = undefined;
        const now = context.currentTime;
        for (const { gain } of [sounding.level, sounding.grinding, sounding.crying])
            gain.setTargetAtTime(0, now, shared.dies / 4);
        for (const source of [...sounding.keeping, sounding.grind]) source.stop(now + shared.dies * 2);
    }
}
