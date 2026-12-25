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
    /** What it mutters now and then, from this near on (0 far off, 1 right before them), every so many seconds, all `layers` at once. */
    mutters?: { id: SampleId; from: number; every: Vec2; layers: readonly Layer[] };
    /** A pressure on the ears that swells as it nears: two low tones beating against each other. */
    pressure?: { hertz: Vec2; level: number };
    /** What it cries from far off, all at once, sinking as it dies away. */
    screams?: { id: SampleId; layers: readonly Layer[] };
    /** How its feet sound as they come down: a low tone, with some of the ground in it, and the iron of it ringing. */
    treads?: {
        hertz: number;
        level: number;
        seconds: number;
        ground: { level: number; hertz: number };
        rings?: readonly number[];
    };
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
    /**
     * Two huge breaths at once, not quite together, with a voice under the other in what it mutters. Far off it
     * screams, close to how a person does.
     */
    goat: {
        keeps: {
            id: 'breath-goat',
            rates: [
                [0.5, 0.57],
                [0.44, 0.51],
            ],
            level: [1.1, 1.5],
            nearing: 1.5,
        },
        mutters: {
            id: 'mutter-goat',
            from: 0.15,
            every: [6, 10],
            layers: [
                { rate: 0.55, level: 0.8 },
                { rate: 0.41, level: 0.75 },
            ],
        },
        pressure: { hertz: [36, 38.2], level: 0.2 },
        screams: {
            id: 'scream-goat',
            layers: [
                { rate: 0.5, level: 1.7 },
                { rate: 0.25, level: 1.4 },
            ],
        },
        treads: { level: 0.95, hertz: 41, seconds: 0.38, ground: { level: 0.24, hertz: 150 } },
        leaps: [
            { id: 'scream-goat', rate: 0.85, level: 1.35 },
            { id: 'scream-goat', rate: 0.43, level: 1.35 },
            { id: 'gasp-goat', rate: 1, level: 0.9 },
        ],
    },
    /** A motor that labours and catches, a crane's slowed, and iron groaning as it is bent. It has no other voice. */
    wreck: {
        keeps: {
            id: 'crane-travelling',
            rates: [
                [0.36, 0.62],
                [0.27, 0.43],
            ],
            level: [0.5, 1.5],
            nearing: 1.5,
        },
        mutters: {
            id: 'groan-metal',
            from: 0,
            every: [7, 13],
            layers: [{ rate: 0.6, level: 0.55 }],
        },
        treads: {
            level: 0.8,
            hertz: 52,
            seconds: 0.26,
            ground: { level: 0.4, hertz: 260 },
            // No two of them in tune: struck plate, not a bell.
            rings: [317, 743, 1187, 2210],
        },
        leaps: [
            { id: 'groan-metal', rate: 1.7, level: 1.3 },
            { id: 'falling-iron', rate: 0.8, level: 1.4 },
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
    /** Struck plate: how loud each of its tones is against the tread, and how long the lowest of them lasts, in seconds. */
    ring: { level: 0.085, seconds: 0.42 },
    /** Iron dragged over the ground: the bands of it, in hertz, how loud, and how long. */
    scrape: { bands: [620, 1750, 3100], level: 0.2, seconds: 0.55 },
    /** Heard from rooms away: how dull, as a lowpass in hertz, and how much of the halls' echo, next to it and furthest off. */
    away: { brightness: [5200, 420], reverb: [0.25, 1.3] },
    /** How far a scream sinks as it goes on, as a share of its rate, and how dull it is at the furthest: it carries. */
    scream: { sinks: 0.87, dullest: 1300 },
} as const;

/** What of a beast is sounding while it hunts. */
type Sounding = {
    keeping: readonly AudioBufferSourceNode[];
    grind: AudioBufferSourceNode;
    level: GainNode;
    grinding: GainNode;
    muttering: GainNode;
    pressing?: GainNode;
    humming: readonly OscillatorNode[];
    dull: BiquadFilterNode;
    panner: PannerNode;
    nextMutter: number;
};

/** How it is heard now: where from, how hard it goes, how hard it is stopping and how near it is, each from 0 to 1. */
export type HeardBeast = { at: Heard; effort: number; slowing: number; nearness: number };

const between = ([from, to]: Vec2): number => lerp(from, to, Math.random());

/** A steady tone into `into`. */
const hum = (context: AudioContext, hertz: number, into: AudioNode): OscillatorNode => {
    const tone = context.createOscillator();
    tone.frequency.value = hertz;
    tone.connect(into);
    tone.start();
    return tone;
};

/**
 * A beast that hunts, as it is heard: a voice from where it stands that sinks as it slows, into stone grinding to a
 * stop, and what it leaps with. The wolf's paws make no sound, the goat's hooves a low thump each, heard from rooms away,
 * as its screams are, and a machine stamps with one foot and scrapes the other after it.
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
        const { grind, brightness, follow } = shared;
        const { rates, level, nearing } = voice.keeps;
        const loud = at.level * lerp(...level, effort) * lerp(1, nearing, nearness);
        sounding.level.gain.setTargetAtTime(loud, now, follow);
        sounding.keeping.forEach(({ playbackRate }, index) => {
            playbackRate.setTargetAtTime(lerp(...rates[index], effort), now, follow);
        });
        sounding.grinding.gain.setTargetAtTime(at.level * grind.level * slowing * clamp(effort * 3, 0, 1), now, 0.06);
        sounding.dull.frequency.setTargetAtTime(lerp(...brightness, clamp(at.level * 1.6, 0, 1)), now, follow);
        turnAround(sounding.panner, at.bearing);
        const { mutters, pressure } = voice;
        sounding.pressing?.gain.setTargetAtTime((pressure?.level ?? 0) * nearness, now, follow);
        if (!mutters || nearness < mutters.from || now < sounding.nextMutter) return;

        sounding.nextMutter = now + between(mutters.every);
        for (const layer of mutters.layers) this.utter(mutters.id, layer, sounding.muttering, at.level);
    }

    /** What it drags after it scraping over the ground where it stands, `far` off as in `tread`. */
    scrape({ bearing, level }: Heard, far = 0): void {
        const { context, noise } = this;
        const out = this.from(bearing, far);
        const { bands, level: loudest, seconds } = shared.scrape;
        for (const [index, frequency] of bands.entries())
            noiseBurst(context, out, noise, {
                frequency: frequency * between([0.9, 1.1]),
                q: 5,
                seconds: seconds * between([0.8, 1.2]),
                level: (loudest * level) / (index + 1),
                attack: 0.09,
            });
    }

    /** A foot set down where it stands, `weight` of it from 0 to 1 and over, and `far` off, from 0 near by to 1 rooms away. */
    tread({ bearing, level }: Heard, weight: number, far = 0): void {
        const { context, noise } = this;
        const { treads } = this.voice;
        if (!treads) return;

        const out = this.from(bearing, far);
        const { hertz, seconds, ground, level: hardest, rings = [] } = treads;
        const loud = hardest * level * weight;
        thump(context, out, { frequency: hertz, seconds, level: loud });
        noiseBurst(context, out, noise, {
            frequency: ground.hertz,
            q: 0.7,
            seconds: 0.1,
            level: loud * ground.level,
        });
        const { ring } = shared;
        for (const [index, tone] of rings.entries())
            thump(context, out, {
                frequency: tone * between([0.96, 1.04]),
                seconds: ring.seconds / (1 + index * 0.6),
                level: (loud * ring.level) / (1 + index * 0.5),
            });
    }

    /** It screams, `far` off. */
    scream({ bearing, level }: Heard, far: number): void {
        const { screams } = this.voice;
        if (!screams) return;

        const { context } = this;
        const { sinks, dullest } = shared.scream;
        const out = this.from(bearing, far, dullest);
        const all = gain(context, 1);
        out(all, 1);
        for (const layer of screams.layers) this.utter(screams.id, layer, all, level, sinks);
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

    /** Heard from `bearing`, however the player turns meanwhile, as each is soon over, and `far` off through the halls. */
    private from(bearing: number, far = 0, dullest: number = shared.away.brightness[1]): Output {
        const { brightness, reverb } = shared.away;
        return (node, share) => {
            const dull = filter(this.context, 'lowpass', lerp(brightness[0], dullest, Math.sqrt(far)));
            const panner = aroundTheHead(this.context, bearing);
            node.connect(dull).connect(panner);
            this.output(panner, share * lerp(...reverb, far));
        };
    }

    /** One playing into `into`, never quite at the same pitch twice, its rate `sinking` to a share of itself. */
    private utter(id: SampleId, { rate, level }: Layer, into: AudioNode, loud: number, sinking = 1): void {
        const { context } = this;
        const buffer = this.recording(id);
        if (!buffer) return;

        const source = context.createBufferSource();
        source.buffer = buffer;
        const pitch = rate * between([0.95, 1.05]);
        source.playbackRate.setValueAtTime(pitch, context.currentTime);
        source.playbackRate.linearRampToValueAtTime(pitch * sinking, context.currentTime + buffer.duration / pitch);
        source.connect(gain(context, level * loud)).connect(into);
        source.start();
    }

    private start(at: Heard): Sounding | undefined {
        const { context, noise, voice } = this;
        const { id, rates } = voice.keeps;
        const buffer = this.recording(id);
        if (voice.mutters) this.recording(voice.mutters.id);
        if (!buffer) return undefined;

        const level = gain(context, 0);
        const grinding = gain(context, 0);
        const muttering = gain(context, 1);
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
        muttering.connect(dull);
        grind
            .connect(filter(context, 'bandpass', shared.grind.hertz, 1.4))
            .connect(grinding)
            .connect(dull);
        dull.connect(panner);
        this.output(panner, shared.reverb);
        grind.start();
        const pressing = voice.pressure && gain(context, 0);
        if (pressing) this.output(pressing, 0);
        const humming = pressing ? (voice.pressure?.hertz ?? []).map((hertz) => hum(context, hertz, pressing)) : [];
        const nextMutter = context.currentTime + 1;
        return { keeping, grind, level, grinding, muttering, pressing, humming, dull, panner, nextMutter };
    }

    private fallSilent(): void {
        const { sounding, context } = this;
        if (!sounding) return;

        this.sounding = undefined;
        const now = context.currentTime;
        const { level, grinding, muttering, pressing } = sounding;
        for (const each of [level, grinding, muttering, pressing]) each?.gain.setTargetAtTime(0, now, shared.dies / 4);
        for (const source of [...sounding.keeping, sounding.grind, ...sounding.humming])
            source.stop(now + shared.dies * 2);
    }
}
