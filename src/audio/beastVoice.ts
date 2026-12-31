import { type BeastCry, caughtTimes } from '../design/huntingBeasts';
import type { SampleId } from '../design/sampleLibrary';
import { clamp, lerp } from '../shared/math';
import { anyWithin } from '../shared/random';
import type { Beast } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { filter, gain, type NoiseBank, recordedLoop } from './soundBeds';
import { aroundTheHead, type Heard, noiseBurst, type Output, thump, turnAround } from './soundEvents';

/** One playing of a recording: how much it is slowed, and how loud. */
type Layer = { rate: number; level: number };

/** One playing of a recording of its own. */
type Utterance = Layer & { id: SampleId };

/** What a beast is heard by. */
type Voice = {
    /**
     * What it keeps up all the while it comes: looping recordings, each with the `rate` it is slowed to when stopped and
     * at its fastest, and whether it is heard only `closeBy`. `level` is how loud
     * it all is, stopped and at its fastest, and `nearing` how many times as loud right before the player.
     */
    keeps: { layers: readonly { id: SampleId; rate: Vec2; closeBy?: true }[]; level: Vec2; nearing: number };
    /** What it mutters now and then, from this near on (0 far off, 1 right before them), every so many seconds, all `layers` at once. */
    mutters?: { id: SampleId; from: number; every: Vec2; layers: readonly Layer[] };
    /** A pressure on the ears that swells as it nears: two low tones beating against each other. */
    pressure?: { hertz: Vec2; level: number };
    /**
     * What it cries from far off, all at once, sinking as it dies away. One with `every` cries of itself, every so many
     * seconds, while it is still a good way off.
     */
    screams?: { layers: readonly Utterance[]; every?: Vec2 };
    /** What it cries at each turn its hunt takes, all at once. */
    cries?: Partial<Record<BeastCry, readonly Utterance[]>>;
    /** How its feet sound as they come down: a low tone, with some of the ground in it, and the iron of it ringing. */
    treads?: {
        hertz: number;
        level: number;
        seconds: number;
        ground: { level: number; hertz: number };
        /** Recorded steps, sounded over it all at once. */
        steps?: readonly Utterance[];
    };
    /** Recordings of what it drags after it, one of them at a time. */
    drags?: readonly Utterance[];
    /** What it leaps with, all at once. */
    leaps: readonly Utterance[];
};

const voices: Record<Beast, Voice> = {
    /** Dogs, slowed until they are something bigger. */
    wolf: {
        keeps: { layers: [{ id: 'growl-wolf', rate: [0.5, 0.78] }], level: [0.1, 1.5], nearing: 1 },
        cries: {
            // A bough breaking under the weight of it, and the last of its breath.
            falls: [
                { id: 'crack-branches', rate: 0.55, level: 1.6 },
                { id: 'snarl-wolf', rate: 0.42, level: 0.7 },
            ],
        },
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
            layers: [
                { id: 'breath-goat', rate: [0.5, 0.57] },
                { id: 'breath-goat', rate: [0.44, 0.51] },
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
            layers: [
                { id: 'scream-goat', rate: 0.5, level: 1.7 },
                { id: 'scream-goat', rate: 0.25, level: 1.4 },
            ],
        },
        treads: { level: 0.95, hertz: 41, seconds: 0.38, ground: { level: 0.24, hertz: 150 } },
        leaps: [
            { id: 'scream-goat', rate: 0.85, level: 1.35 },
            { id: 'scream-goat', rate: 0.43, level: 1.35 },
            { id: 'gasp-goat', rate: 1, level: 0.9 },
        ],
    },
    /**
     * A worn engine that labours and catches, breath drawn through a machine close by, and under them something with a
     * throat. Far off it screeches, iron on iron, with the halls round it.
     */
    wreck: {
        keeps: {
            layers: [
                { id: 'motor-clatter', rate: [0.42, 0.95] },
                { id: 'crane-travelling', rate: [0.3, 0.55] },
                { id: 'breath-machine', rate: [0.5, 0.72], closeBy: true },
            ],
            level: [0.7, 1.5],
            nearing: 1.6,
        },
        mutters: {
            id: 'roar-deep',
            from: 0.05,
            every: [6, 11],
            layers: [
                { rate: 0.46, level: 0.6 },
                { rate: 0.33, level: 0.6 },
            ],
        },
        pressure: { hertz: [33, 35.3], level: 0.2 },
        screams: {
            every: [12, 24],
            layers: [
                { id: 'screech-metal', rate: 0.48, level: 1.5 },
                { id: 'roar-machine', rate: 0.42, level: 1.3 },
                { id: 'screech-train', rate: 0.62, level: 0.5 },
            ],
        },
        cries: {
            // A motor that turns over, fails and turns over again, the iron round it taking the weight.
            rouses: [
                { id: 'motor-starter', rate: 0.82, level: 1.2 },
                { id: 'groan-creaking', rate: 1.25, level: 0.7 },
            ],
            stands: [
                { id: 'roar-machine', rate: 0.62, level: 1.6 },
                { id: 'screech-metal', rate: 0.6, level: 0.9 },
            ],
            catches: [
                { id: 'roar-deep', rate: 0.75, level: 1.3 },
                { id: 'screech-metal', rate: 0.95, level: 0.5 },
            ],
            stumbles: [
                { id: 'clang-deep', rate: 0.95, level: 0.8 },
                { id: 'groan-metal', rate: 1.1, level: 0.6 },
            ],
            falls: [
                { id: 'groan-metal', rate: 0.7, level: 1 },
                { id: 'clang-deep', rate: 0.7, level: 1 },
            ],
        },
        treads: {
            level: 0.8,
            hertz: 40,
            seconds: 0.36,
            ground: { level: 0.3, hertz: 260 },
            steps: [
                { id: 'stomp-heavy', rate: 0.8, level: 1.1 },
                { id: 'stomp-plate', rate: 0.72, level: 0.8 },
            ],
        },
        drags: [
            { id: 'drag-iron', rate: 0.8, level: 0.75 },
            { id: 'drag-iron', rate: 0.62, level: 0.8 },
            { id: 'drag-pipe', rate: 0.7, level: 0.6 },
        ],
        leaps: [
            { id: 'roar-machine', rate: 0.95, level: 1.5 },
            { id: 'grinder-steel', rate: 0.9, level: 1.1 },
            { id: 'screech-metal', rate: 0.8, level: 0.9 },
            { id: 'falling-iron', rate: 0.8, level: 1 },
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
    /** Heard from rooms away: how dull, as a lowpass in hertz, and how much of the halls' echo, next to it and furthest off. */
    away: { brightness: [5200, 420], reverb: [0.25, 1.3] },
    /**
     * How far a scream sinks as it goes on, as a share of its rate, how dull it is at the furthest, as it carries, and how
     * near one that cries of itself still does, in metres.
     */
    scream: { sinks: 0.87, dullest: 1300, nearest: 9 },
} as const;

/** What of a beast is sounding while it hunts. */
type Sounding = {
    keeping: readonly { source: AudioBufferSourceNode; level: GainNode }[];
    grind: AudioBufferSourceNode;
    level: GainNode;
    grinding: GainNode;
    muttering: GainNode;
    pressing?: GainNode;
    humming: readonly OscillatorNode[];
    dull: BiquadFilterNode;
    panner: PannerNode;
    nextMutter: number;
    nextScream: number;
};

/**
 * How it is heard now: where from, how hard it goes, how hard it is stopping and how near it is, each from 0 to 1; and
 * where a cry that carries is heard from, how many metres off and how `far` that is, from 0 near by to 1 rooms away.
 */
export type HeardBeast = {
    at: Heard;
    effort: number;
    slowing: number;
    nearness: number;
    carried: { at: Heard; metres: number; far: number };
};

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
 * as its screams are, and a wrecked machine stamps with one foot, drags the other after it and screeches.
 */
export class BeastVoice {
    private readonly voice: Voice;
    private sounding?: Sounding;
    /** The level of its last scream. */
    private screaming?: GainNode;

    constructor(
        private readonly kind: Beast,
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly output: Output,
        /** A recording, once it has loaded; the first asking starts the load. */
        private readonly recording: (id: SampleId) => AudioBuffer | undefined,
    ) {
        this.voice = voices[kind];
    }

    /** Has all it is heard by loaded. */
    ready(): void {
        for (const { id } of [...this.voice.keeps.layers, ...this.utterances]) this.recording(id);
    }

    /** Sounds as `heard` has it, or falls silent. Called every frame while it hunts. */
    follow(heard: HeardBeast | undefined): void {
        const { context, voice } = this;
        if (!heard) {
            this.fallSilent();
            return;
        }
        // Asked for early, so that they have loaded by the time it leaps.
        for (const { id } of this.utterances) this.recording(id);
        const { at, effort, slowing, nearness, carried } = heard;
        const sounding = (this.sounding ??= this.start(at));
        if (!sounding) return;

        const now = context.currentTime;
        const { grind, brightness, follow } = shared;
        const { layers, level, nearing } = voice.keeps;
        const loud = at.level * lerp(...level, effort) * lerp(1, nearing, nearness);
        sounding.level.gain.setTargetAtTime(loud, now, follow);
        sounding.keeping.forEach(({ source, level: own }, index) => {
            const { rate, closeBy } = layers[index];
            source.playbackRate.setTargetAtTime(lerp(...rate, effort), now, follow);
            own.gain.setTargetAtTime(closeBy ? nearness : 1, now, follow);
        });
        sounding.grinding.gain.setTargetAtTime(at.level * grind.level * slowing * clamp(effort * 3, 0, 1), now, 0.06);
        sounding.dull.frequency.setTargetAtTime(lerp(...brightness, clamp(at.level * 1.6, 0, 1)), now, follow);
        turnAround(sounding.panner, at.bearing);
        const { mutters, pressure, screams } = voice;
        if (screams?.every && now >= sounding.nextScream && carried.metres > shared.scream.nearest) {
            sounding.nextScream = now + anyWithin(screams.every);
            this.scream(carried.at, carried.far);
        }
        sounding.pressing?.gain.setTargetAtTime((pressure?.level ?? 0) * nearness, now, follow);
        if (!mutters || nearness < mutters.from || now < sounding.nextMutter) return;

        sounding.nextMutter = now + anyWithin(mutters.every);
        for (const layer of mutters.layers) this.utter(mutters.id, layer, sounding.muttering, at.level);
    }

    /** Every recording it utters rather than keeps up. */
    private get utterances(): readonly { id: SampleId }[] {
        const { leaps, screams, cries = {}, treads, drags = [] } = this.voice;
        return [
            ...leaps,
            ...(screams?.layers ?? []),
            ...Object.values(cries).flat(),
            ...(treads?.steps ?? []),
            ...drags,
        ];
    }

    /** What it cries at `cry`, `far` off as in `tread`. */
    cry(cry: BeastCry, { bearing, level }: Heard, far: number): void {
        this.utterFrom(this.voice.cries?.[cry] ?? [], bearing, level, far);
    }

    /** What it drags after it over the ground where it stands, `far` off as in `tread`. */
    scrape({ bearing, level }: Heard, far = 0): void {
        const { drags } = this.voice;
        if (drags) this.utterFrom([drags[Math.floor(Math.random() * drags.length)]], bearing, level, far);
    }

    /** All of `utterances` at once, from `bearing` and `far` off. */
    private utterFrom(utterances: readonly Utterance[], bearing: number, level: number, far: number): void {
        const all = gain(this.context, 1);
        this.from(bearing, far)(all, 1);
        for (const utterance of utterances) this.utter(utterance.id, utterance, all, level);
    }

    /** A foot set down where it stands, `weight` of it from 0 to 1 and over, and `far` off, from 0 near by to 1 rooms away. */
    tread({ bearing, level }: Heard, weight: number, far = 0): void {
        const { context, noise } = this;
        const { treads } = this.voice;
        if (!treads) return;

        const out = this.from(bearing, far);
        const { hertz, seconds, ground, level: hardest, steps = [] } = treads;
        const loud = hardest * level * weight;
        thump(context, out, { frequency: hertz, seconds, level: loud });
        noiseBurst(context, out, noise, {
            frequency: ground.hertz,
            q: 0.7,
            seconds: 0.1,
            level: loud * ground.level,
        });
        this.utterFrom(steps, bearing, level * weight, far);
    }

    /** It screams, `far` off. */
    scream({ bearing, level }: Heard, far: number): void {
        const { screams } = this.voice;
        if (!screams) return;

        const { context } = this;
        const { sinks, dullest } = shared.scream;
        const out = this.from(bearing, far, dullest);
        const all = gain(context, 1);
        this.screaming = all;
        out(all, 1);
        for (const layer of screams.layers) this.utter(layer.id, layer, all, level, sinks);
    }

    /** Lets its last scream die away, if it still sounds. */
    hushScream(): void {
        this.screaming?.gain.setTargetAtTime(0, this.context.currentTime, shared.dies / 4);
        this.screaming = undefined;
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
        thump(context, out, {
            frequency: 46,
            seconds: 0.5,
            level: 1,
            reverb: 0.1,
            delay: caughtTimes(this.kind).lands,
        });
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
        const pitch = rate * anyWithin([0.95, 1.05]);
        source.playbackRate.setValueAtTime(pitch, context.currentTime);
        source.playbackRate.linearRampToValueAtTime(pitch * sinking, context.currentTime + buffer.duration / pitch);
        source.connect(gain(context, level * loud)).connect(into);
        source.start();
    }

    private start(at: Heard): Sounding | undefined {
        const { context, noise, voice } = this;
        const buffers = voice.keeps.layers.map(({ id }) => this.recording(id));
        if (voice.mutters) this.recording(voice.mutters.id);
        if (!buffers.every((buffer) => buffer !== undefined)) return undefined;

        const level = gain(context, 0);
        const grinding = gain(context, 0);
        const muttering = gain(context, 1);
        const dull = filter(context, 'lowpass', shared.brightness[0]);
        const panner = aroundTheHead(context, at.bearing);
        const start = Math.random();
        const keeping = voice.keeps.layers.map(({ rate: [slowest], closeBy }, index) => {
            const buffer = buffers[index];
            const source = recordedLoop(context, buffer, start);
            source.playbackRate.value = slowest;
            const own = gain(context, closeBy ? 0 : 1);
            source.connect(own).connect(level);
            return { source, level: own };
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
        const nextScream = context.currentTime + anyWithin(voice.screams?.every ?? [0, 0]);
        const placed = { level, grinding, muttering, dull, panner };
        return { ...placed, keeping, grind, pressing, humming, nextMutter, nextScream };
    }

    private fallSilent(): void {
        const { sounding, context } = this;
        if (!sounding) return;

        this.sounding = undefined;
        const now = context.currentTime;
        const { level, grinding, muttering, pressing } = sounding;
        for (const each of [level, grinding, muttering, pressing]) each?.gain.setTargetAtTime(0, now, shared.dies / 4);
        for (const source of [...sounding.keeping.map((each) => each.source), sounding.grind, ...sounding.humming])
            source.stop(now + shared.dies * 2);
    }
}
