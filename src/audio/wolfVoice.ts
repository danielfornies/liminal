import { loopPadding, type SampleId } from '../design/sampleLibrary';
import { clamp, lerp } from '../shared/math';
import { filter, gain, type NoiseBank } from './soundBeds';
import { aroundTheHead, type Heard, noiseBurst, type Output, thump, turnAround } from './soundEvents';

/** The recordings the wolf is heard by: dogs, slowed until they are something bigger. */
const recordings = { growl: 'growl-wolf', snarl: 'snarl-wolf', attack: 'attack-wolf' } as const satisfies Record<
    string,
    SampleId
>;

const voice = {
    /** How loud its growl is at arm's length, stopped and at its fastest, and how it is slowed for each. */
    growl: { level: [0.1, 1.5], rate: [0.5, 0.78] },
    /** Stone grinding on stone as it comes to a stop, and the band of it. */
    grind: { level: 0.5, hertz: 170 },
    /** Seconds the growl takes to follow it, and to die away. */
    follow: 0.18,
    dies: 0.5,
    /** The dullness of what is far off, against close by, as a lowpass in hertz. */
    brightness: [700, 5200],
    reverb: 0.25,
    tread: 0.55,
    attack: { level: 1.25, rate: 0.82 },
    snarl: { level: 1.1, rate: 0.68 },
} as const;

/** What of the wolf is sounding while it hunts. */
type Growling = {
    growl: AudioBufferSourceNode;
    grind: AudioBufferSourceNode;
    level: GainNode;
    grinding: GainNode;
    dull: BiquadFilterNode;
    panner: PannerNode;
};

/** How it is heard now: where from, how hard it goes and how hard it is stopping, each from 0 to 1. */
export type HeardGrowl = { at: Heard; effort: number; slowing: number };

/**
 * The wolf that hunts, as it is heard: a growl from where it stands that sinks as it slows, into stone grinding to a
 * stop; its heavy tread; and the snarl as it leaps.
 */
export class WolfVoice {
    private growling?: Growling;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly output: Output,
        /** A recording, once it has loaded; the first asking starts the load. */
        private readonly recording: (id: SampleId) => AudioBuffer | undefined,
    ) {}

    /** Growls as `heard` has it, or falls silent. Called every frame while it hunts. */
    growl(heard: HeardGrowl | undefined): void {
        const { context } = this;
        if (!heard) {
            this.fallSilent();
            return;
        }
        // Asked for early, so that they have loaded by the time it leaps.
        this.recording(recordings.attack);
        this.recording(recordings.snarl);
        const { at, effort, slowing } = heard;
        const sounding = (this.growling ??= this.start(at));
        if (!sounding) return;

        const now = context.currentTime;
        const { growl, grind, brightness, follow } = voice;
        sounding.level.gain.setTargetAtTime(at.level * lerp(...growl.level, effort), now, follow);
        sounding.growl.playbackRate.setTargetAtTime(lerp(...growl.rate, effort), now, follow);
        sounding.grinding.gain.setTargetAtTime(at.level * grind.level * slowing * clamp(effort * 3, 0, 1), now, 0.06);
        sounding.dull.frequency.setTargetAtTime(lerp(...brightness, clamp(at.level * 1.6, 0, 1)), now, follow);
        turnAround(sounding.panner, at.bearing);
    }

    /** A paw of stone coming down, heard from `at`. */
    tread({ bearing, level }: Heard): void {
        const { context, noise } = this;
        const out = this.from(bearing);
        const loud = voice.tread * level;
        thump(context, out, { frequency: 62, seconds: 0.22, level: loud, reverb: 0.2 });
        noiseBurst(context, out, noise, { frequency: 420, q: 0.8, seconds: 0.12, level: loud * 0.5, reverb: 0.2 });
    }

    /** It leaps: a snarl in the player's face, cut off dead after `seconds`. */
    maul({ bearing }: Heard, seconds: number): void {
        const { context } = this;
        const out = this.from(bearing);
        const now = context.currentTime;
        for (const kind of ['attack', 'snarl'] as const) {
            const buffer = this.recording(recordings[kind]);
            if (!buffer) continue;

            const source = context.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = voice[kind].rate;
            const level = gain(context, voice[kind].level);
            level.gain.setValueAtTime(voice[kind].level, now + seconds - 0.06);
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

    private start(at: Heard): Growling | undefined {
        const { context, noise } = this;
        const buffer = this.recording(recordings.growl);
        if (!buffer) return undefined;

        const growl = context.createBufferSource();
        growl.buffer = buffer;
        growl.loop = true;
        growl.loopStart = loopPadding;
        growl.loopEnd = buffer.duration - loopPadding;
        growl.playbackRate.value = voice.growl.rate[0];
        const grind = context.createBufferSource();
        grind.buffer = noise.brown;
        grind.loop = true;
        const level = gain(context, 0);
        const grinding = gain(context, 0);
        const dull = filter(context, 'lowpass', voice.brightness[0]);
        const panner = aroundTheHead(context, at.bearing);
        growl.connect(level).connect(dull);
        grind
            .connect(filter(context, 'bandpass', voice.grind.hertz, 1.4))
            .connect(grinding)
            .connect(dull);
        dull.connect(panner);
        this.output(panner, voice.reverb);
        growl.start(0, loopPadding + Math.random() * (buffer.duration - 2 * loopPadding));
        grind.start();
        return { growl, grind, level, grinding, dull, panner };
    }

    private fallSilent(): void {
        const { growling, context } = this;
        if (!growling) return;

        this.growling = undefined;
        const now = context.currentTime;
        for (const { gain } of [growling.level, growling.grinding]) gain.setTargetAtTime(0, now, voice.dies / 4);
        for (const source of [growling.growl, growling.grind]) source.stop(now + voice.dies * 2);
    }
}
