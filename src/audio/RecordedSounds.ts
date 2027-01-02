import { loopPadding, type SampleId } from '../design/sampleLibrary';
import {
    type DistantSounds,
    distantSoundsOf,
    type EmitterVoice as EmitterTuning,
    type Programme,
    presenceOf,
    sampleConfig,
    samplesFor,
} from '../design/samples';
import type { Call } from '../design/sensing';
import { clamp, lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { anyBetween, randomSeed, SeededRandom } from '../shared/random';
import { servedUrl } from '../shared/served';
import type { Effort } from '../types/gait';
import type { Mood } from '../types/moods';
import {
    type Blows,
    type DistantBedKind,
    type DistantCallKind,
    distantBedKinds,
    type EmitterKind,
    type SampleKind,
} from '../types/samples';
import type { ZoneId } from '../types/world';
import { filter, gain, type NoiseBank, recordedLoop } from './soundBeds';
import {
    aroundTheHead,
    type Heard,
    nextInterval,
    type Output,
    type PassingSounds,
    Somewhere,
    thump,
    turnAround,
} from './soundEvents';
import { unpacked } from './unpacking';

/**
 * Something sounding within earshot: what it plays, where it is as the player hears it, and how far off in
 * metres. `key` tells it from the others from one frame to the next.
 */
export type HeardEmitter = {
    key: string;
    kind: EmitterKind;
    programme: Programme;
    at: Heard;
    distance: number;
    /** When it strikes, if that is all that is heard of it. */
    blows?: Blows;
};

/** One thing playing: its sound, how loud and where it is heard, and how to stop it. */
type EmitterVoice = {
    level: GainNode;
    near: GainNode;
    dull: BiquadFilterNode;
    panner: PannerNode;
    stop: () => void;
    repertoire?: Repertoire;
    striker?: Striker;
};

/** Something heard only as it strikes: which blow it last struck. */
type Striker = { bus: AudioNode; struck: number };

/** A carousel's organ going through its tunes: which it last played, when the next is due and how faint this one is. */
type Repertoire = { kind: SampleKind; bus: AudioNode; last?: SampleId; due: number; playing: boolean; faint: boolean };

/** A bed heard far off: which recording, how loud, and where it is heard from. */
type DistantBed = { id: SampleId; level: GainNode; somewhere: Somewhere; stop: () => void };

const heldKinds: readonly SampleKind[] = sampleConfig.heldUnderMusic;

/** Whether a sample of `kind` waits while a piece of music plays. */
const heldUnderMusic = (kind: SampleKind): boolean => heldKinds.includes(kind);

const anyOf = <T>(choices: readonly T[]): T => choices[Math.floor(Math.random() * choices.length)];

/** The recording of someone knocking at a door, fetched as soon as the sound starts. */
const knockSample: SampleId = 'knock-bedroom-door';

/** Seconds a knock waits for its recording to load before it gives up: a late knock would be a wrong one. */
const knockPatience = 1;

/** How loud the knock is, before the door's distance. */
const knockLevel = 0.7;

/** The loudest any knock is played, however near: nobody's ears are to be hurt. */
const loudestKnock = 1.1;

/** Seconds into the recording at which each knuckle falls. */
const knuckles = [0.08, 0.27, 0.47] as const;

/** Where in the recording the first knuckle falls, and how long until the next would, in seconds. */
const firstKnuckle = { from: 0.05, seconds: 0.2 } as const;

/**
 * A sound that shows the way on (`design/sensing.ts`): how loud it is and how high its band reaches, in hertz, as far off as
 * it sounds, or `faint`, from a long way further; the seconds it fades in and out over; and how loud its one knock is.
 */
const signVoice = {
    heard: { level: 0.75, hertz: 2400 },
    faint: { level: 0.34, hertz: 1300 },
    fades: [0.4, 1.6],
    knock: 1.1,
} as const;

/**
 * Seconds of listening a recording is kept unpacked after anything last wanted it: long enough to come back to a room. A
 * song takes 16 MB unpacked and less than half of one as its file, which is kept to unpack again, however bad the line.
 */
export const recordingKeeping = { keepsFor: 120, tidiesEvery: 5 } as const;

const sourceOf = (id: SampleId): string => servedUrl(`sounds/${id}.m4a`);

/** A needle in a worn groove: sparse clicks and pops of every size, over a faint hiss. */
const crackleBuffer = (context: BaseAudioContext): AudioBuffer => {
    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * 0.04;
    for (let pop = 0; pop < 90; pop++) {
        const at = Math.floor(Math.random() * (samples.length - 200));
        const size = Math.random() ** 3;
        const length = 8 + Math.floor(size * 120);
        for (let i = 0; i < length; i++) samples[at + i] += (Math.random() * 2 - 1) * size * (1 - i / length) ** 2;
    }
    return buffer;
};

/**
 * The recorded sounds of `design/samples.ts`, as the place's mood lets them be heard: gramophones, radios
 * and televisions left playing, groups of statues murmuring like a crowd far off, things in the room that
 * run on their own, whispers close by, and what the zone hears far off. Each recording loads the first time
 * it is wanted; until then it is not heard.
 */
export class RecordedSounds {
    /** Through these everything here reaches the mix, so an uneasy hush drains it with the rest. */
    readonly buses: readonly GainNode[];
    private readonly room: GainNode;
    private readonly far: GainNode;
    private readonly calls: GainNode;
    private readonly knocks: GainNode;
    /** What shows the way on is heard whatever hush the place has fallen into. */
    private readonly signs: GainNode;
    /** What the player's own steps and breath leave of what is heard far off, and of a knock. */
    private readonly covered: { far: GainNode; calls: GainNode; knocks: GainNode };
    /** Holds back what is heard far off now and then, so that nothing else draws the ear. */
    spared = false;
    private readonly buffers = new Map<SampleId, AudioBuffer>();
    private readonly asked = new Set<SampleId>();
    /** The file of each recording, as it was fetched. */
    private readonly files = new Map<SampleId, ArrayBuffer>();
    /** When each recording that may be let go was last wanted, in the context's seconds. Any other is kept for good. */
    private readonly wantedAt = new Map<SampleId, number>();
    private nextTidy = 0;
    private readonly voices = new Map<string, EmitterVoice>();
    private crackle?: AudioBuffer;
    private readonly beds = new Map<DistantBedKind, DistantBed>();
    /** The mood each bed last chose its recording for. */
    private readonly bedMoods = new Map<DistantBedKind, Mood>();
    /** The recordings to crossfade each bed to once they have loaded. */
    private readonly bedsWanted = new Map<DistantBedKind, SampleId>();
    private nextCall?: number;
    /** The zone and mood the calls were last weighed for, and the odds of each call heard there. */
    private callPlace?: string;
    private callOdds: Partial<Record<DistantCallKind, number>> = {};
    private nextWhisper?: number;
    /** When the whisper now heard falls silent, in the context's seconds. */
    private whisperEnds = 0;
    /** How much the music gives way to the nearest thing playing, as `hear` last found it. */
    private playing = 0;
    /** Whether a piece of music is playing, so voices wait (`sampleConfig.heldUnderMusic`). */
    private underMusic = false;
    /** The mood last heard, for the tunes a carousel takes up. */
    private mood: Mood = 'serene';
    /** The share of its level each swelling bed is heard at, and when it next drifts. */
    private readonly swells = new Map<DistantBedKind, { share: number; until: number }>();
    private coveredBy: Effort = 'still';
    /** When the organ last called from far off falls silent, so no two play over one another. */
    private organEnds = 0;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        output: Output,
        private readonly passing: PassingSounds,
    ) {
        this.room = gain(context, 1);
        this.far = gain(context, 1);
        this.calls = gain(context, 1);
        this.knocks = gain(context, 1);
        this.signs = gain(context, 1);
        output(this.room, 0.8);
        this.covered = { far: gain(context, 1), calls: gain(context, 1), knocks: gain(context, 1) };
        for (const bus of ['far', 'calls', 'knocks'] as const) this[bus].connect(this.covered[bus]);
        output(this.covered.far, 0.15);
        output(this.covered.calls, 1.5);
        output(this.covered.knocks, 0.5);
        output(this.signs, 0.9);
        this.buses = [this.room, this.far, this.calls, this.knocks];
        this.buffer(knockSample);
    }

    /**
     * How much the music should give way to what is heard here now, from 0 to 1: a whisper, or something
     * playing near enough to listen to. What is heard far off never counts.
     */
    get presence(): number {
        const whispering = this.context.currentTime < this.whisperEnds ? sampleConfig.whisper.presence : 0;
        return Math.max(whispering, this.playing);
    }

    /**
     * Lets whispers come, and what is heard far off, as the place's mood and zone have them, and no voice
     * while `underMusic` a piece of music plays. The birds and insects sing as much as `birdsong` leaves them. The zone is
     * done out in `finish`.
     */
    update(zone: ZoneId, mood: Mood, underMusic: boolean, birdsong: number, finish = 0): void {
        this.underMusic = underMusic;
        this.mood = mood;
        const now = this.context.currentTime;
        const perSecond = sampleConfig.moods[mood].whispers / 60;
        if (perSecond <= 0) {
            this.nextWhisper = undefined;
        } else if (this.nextWhisper === undefined) {
            this.nextWhisper = now + nextInterval(perSecond);
            for (const id of samplesFor('whispers', mood)) this.passingBuffer(id);
        } else if (now >= this.nextWhisper) {
            if (!underMusic && !this.spared) this.whisper(mood);
            this.nextWhisper = now + nextInterval(perSecond);
        }
        const distant = distantSoundsOf(zone, finish);
        this.hearBeds(distant, mood, birdsong);
        this.hearCalls(`${zone} ${finish} ${mood}`, distant, mood);
        if (now >= this.nextTidy) {
            this.nextTidy = now + recordingKeeping.tidiesEvery;
            this.tidy(now);
        }
    }

    /** Lets go of the recordings nothing has wanted for a while, and could not want at any moment. */
    private tidy(now: number): void {
        for (const id of this.comingUp()) if (this.wantedAt.has(id)) this.wantedAt.set(id, now);
        for (const [id, at] of this.wantedAt) {
            if (!this.buffers.has(id) || now - at <= recordingKeeping.keepsFor) continue;

            this.buffers.delete(id);
            this.asked.delete(id);
            this.wantedAt.delete(id);
        }
    }

    /** What sounds here now or was loaded ahead to: the beds, the calls, the whispers and the tunes of a carousel. */
    private comingUp(): SampleId[] {
        const kinds = new Set(typedEntries(this.callOdds).map(([kind]): SampleKind => kind));
        if (this.nextWhisper !== undefined) kinds.add('whispers');
        for (const { repertoire } of this.voices.values()) if (repertoire) kinds.add(repertoire.kind);
        return [
            ...[...kinds].flatMap((kind) => samplesFor(kind, this.mood)),
            ...[...this.beds.values()].map((bed) => bed.id),
            ...this.bedsWanted.values(),
        ];
    }

    /**
     * Plays what is sounding within earshot, fading in what has come into reach and out what has left it. What
     * strikes does so as its machine is seen to, `seconds` being how long the machines have turned.
     */
    hear(heard: readonly HeardEmitter[], seconds: number): void {
        const now = this.context.currentTime;
        const { fade } = sampleConfig;
        const keys = new Set(heard.map((each) => each.key));
        this.playing = 0;
        for (const [key, voice] of this.voices) {
            if (keys.has(key)) continue;

            voice.level.gain.setTargetAtTime(0, now, fade / 3);
            window.setTimeout(voice.stop, fade * 1000 * 2);
            this.voices.delete(key);
        }
        for (const each of heard) {
            const voice = this.voices.get(each.key) ?? this.startEmitter(each);
            if (!voice) continue;

            if (!voice.repertoire) this.passingBuffer(each.programme.sample);
            const held = this.underMusic && heldUnderMusic(each.programme.kind);
            const { repertoire, striker } = voice;
            if (striker) this.strike(striker, each, seconds);
            if (repertoire) this.takeUpTune(repertoire, held);
            const faint = repertoire?.faint ? sampleConfig.repertoire.faint : undefined;
            const silent = repertoire && !repertoire.playing;
            if (!held && !silent && !faint) this.playing = Math.max(this.playing, presenceOf(each.kind, each.distance));
            const { level, reach, band } = sampleConfig.emitters[each.kind];
            const loudness = level * each.at.level * (faint?.level ?? 1);
            voice.near.gain.setTargetAtTime(held ? 0 : loudness, now, held ? 0.6 : 0.08);
            turnAround(voice.panner, each.at.bearing);
            const open = band[1] * clamp(1.2 - each.distance / reach, 0.3, 1);
            voice.dull.frequency.setTargetAtTime(Math.min(open, faint?.hertz ?? open), now, 0.2);
        }
    }

    /** Covers what is heard far off, and a knock less, with the steps and the breath of a body going about with such `effort`. */
    cover(effort: Effort): void {
        if (effort === this.coveredBy) return;

        this.coveredBy = effort;
        const now = this.context.currentTime;
        const { far, knock, seconds } = sampleConfig.covered;
        const { covered } = this;
        for (const { gain } of [covered.far, covered.calls]) gain.setTargetAtTime(far[effort], now, seconds / 3);
        covered.knocks.gain.setTargetAtTime(knock[effort], now, seconds / 3);
    }

    /** Turns the beds heard far off to where a player facing `yaw` hears them, `seconds` after the last turn. */
    face(yaw: number, seconds: number): void {
        for (const bed of this.beds.values()) bed.somewhere.turn(yaw, seconds);
    }

    /**
     * Someone knocking at a door, heard from `at`. It sounds as soon as the recording has loaded, and not at
     * all if that takes more than `knockPatience` seconds.
     */
    knock(at: Heard): void {
        const { context } = this;
        this.onceLoaded(knockSample, knockPatience, (buffer) => {
            const source = context.createBufferSource();
            source.buffer = buffer;
            source
                .connect(gain(context, knockLevel * at.level))
                .connect(this.passing.place(at.bearing, 0, buffer.duration))
                .connect(this.knocks);
            source.start();
        });
    }

    /**
     * Someone at the door of whoever sleeps (`design/sleeping.ts`), heard from `at`: from far off through walls, dulled over
     * `muffled` hertz, or right there, with the side of a `fist`.
     */
    knockOnSleeper(at: Heard, muffled: number, fist: boolean): void {
        const { context } = this;
        this.onceLoaded(knockSample, knockPatience, (buffer) => {
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = fist ? 0.72 : 0.96;
            source
                .connect(filter(context, 'lowpass', muffled))
                .connect(gain(context, Math.min(loudestKnock, knockLevel * at.level)))
                .connect(this.passing.place(at.bearing, 0, buffer.duration * 1.5))
                .connect(this.signs);
            source.start();
            if (!fist) return;

            const placed = this.passing.place(at.bearing, 0, 2);
            placed.connect(this.signs);
            const level = Math.min(0.5, 0.4 * at.level);
            for (const delay of knuckles.map((seconds) => seconds / 0.72))
                thump(context, (node) => node.connect(placed), { frequency: 62, seconds: 0.4, level, delay });
        });
    }

    /** One knuckle on a door, once, heard from `at`: nobody asking to be let in. */
    knockOnce(at: Heard): void {
        const { context } = this;
        const { from, seconds } = firstKnuckle;
        this.onceLoaded(knockSample, knockPatience, (buffer) => {
            const now = context.currentTime;
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = 0.86;
            const envelope = gain(context, signVoice.knock * at.level);
            envelope.gain.setValueAtTime(signVoice.knock * at.level, now + seconds * 0.7);
            envelope.gain.linearRampToValueAtTime(0, now + seconds);
            source
                .connect(envelope)
                .connect(this.passing.place(at.bearing, 0, seconds))
                .connect(this.signs);
            source.start(now, from, seconds);
        });
    }

    /** A recording `call` heard from far off, on the side at `bearing`, to show the way on by. */
    sign({ sample: id, seconds, faint }: Exclude<Call, 'bird'>, bearing: number): void {
        const { context } = this;
        const { fades } = signVoice;
        const { level, hertz } = faint ? signVoice.faint : signVoice.heard;
        this.onceLoaded(id, 4, (buffer) => {
            const now = context.currentTime;
            const length = Math.min(seconds, buffer.duration - loopPadding);
            const source = context.createBufferSource();
            source.buffer = buffer;
            const envelope = gain(context, 0);
            envelope.gain.setValueAtTime(0, now);
            envelope.gain.linearRampToValueAtTime(level, now + Math.min(fades[0], length / 4));
            envelope.gain.setValueAtTime(level, now + Math.max(length - fades[1], length / 2));
            envelope.gain.linearRampToValueAtTime(0, now + length);
            source
                .connect(filter(context, 'lowpass', hertz))
                .connect(envelope)
                .connect(this.passing.place(bearing, 0.05, length))
                .connect(this.signs);
            source.start(now, loopPadding, length);
        });
    }

    /** Has `sound` play a recording at once, or as soon as it has loaded, if that is within `patience` seconds. */
    private onceLoaded(id: SampleId, patience: number, sound: (buffer: AudioBuffer) => void): void {
        const deadline = this.context.currentTime + patience;
        const tries = (): void => {
            const buffer = id === knockSample ? this.buffer(id) : this.passingBuffer(id);
            if (buffer) sound(buffer);
            else if (this.context.currentTime < deadline) setTimeout(tries, 50);
        };
        tries();
    }

    /** The sound of `id` as {@link buffer} has it, kept only while something here goes on wanting it. */
    private passingBuffer(id: SampleId): AudioBuffer | undefined {
        if (!this.asked.has(id) || this.wantedAt.has(id)) this.wantedAt.set(id, this.context.currentTime);
        return this.load(id);
    }

    /** The sound of `id`, once it has loaded; the first asking starts the load. It is kept from then on, ready at once. */
    buffer(id: SampleId): AudioBuffer | undefined {
        this.wantedAt.delete(id);
        return this.load(id);
    }

    private load(id: SampleId): AudioBuffer | undefined {
        if (!this.asked.has(id)) {
            this.asked.add(id);
            this.fileOf(id)
                // Unpacking takes the bytes it is given, so it is given a copy.
                .then((file) => unpacked(this.context, file.slice(0)))
                .then((decoded) => this.buffers.set(id, decoded))
                .catch(() => console.info(`Cannot play ${sourceOf(id)}`));
        }
        return this.buffers.get(id);
    }

    private async fileOf(id: SampleId): Promise<ArrayBuffer> {
        const kept = this.files.get(id);
        if (kept) return kept;

        const response = await fetch(sourceOf(id));
        if (!response.ok) throw new Error(response.statusText);

        const file = await response.arrayBuffer();
        this.files.set(id, file);
        return file;
    }

    /**
     * `buffer` playing round and round from a random point, as if it had been playing a while, worn as far
     * as `warp` has it: slowed, its speed wavering like a tired motor.
     */
    private play(buffer: AudioBuffer, warp: number): { source: AudioBufferSourceNode; stop: () => void } {
        const { context } = this;
        const source = recordedLoop(context, buffer);
        const speed = 1 - sampleConfig.warp.slowest * warp;
        source.playbackRate.value = speed;
        const wobble = context.createOscillator();
        wobble.frequency.value = anyBetween(0.3, 0.7);
        wobble.connect(gain(context, speed * sampleConfig.warp.waver * warp)).connect(source.playbackRate);
        wobble.start();
        const stop = () => {
            source.stop();
            wobble.stop();
        };
        return { source, stop };
    }

    /** Starts something playing, silent at first; nothing yet if its recording has still to load. */
    private startEmitter({ key, kind, programme, at, blows }: HeardEmitter): EmitterVoice | undefined {
        const takesTurns = programme.kind === 'organ';
        const buffer = takesTurns ? undefined : this.passingBuffer(programme.sample);
        if (!takesTurns && !buffer) return undefined;

        const { context } = this;
        const { band, hiss } = sampleConfig.emitters[kind];
        const level = gain(context, 0);
        const near = gain(context, 0);
        const dull = filter(context, 'lowpass', band[1]);
        const panner = aroundTheHead(context, at.bearing);
        const bus = filter(context, 'highpass', band[0]);
        bus.connect(level);
        let stop = () => {};
        let repertoire: Repertoire | undefined;
        const striker = blows && { bus, struck: Number.NaN };
        if (striker) {
            stop = () => bus.disconnect();
        } else if (buffer) {
            const played = this.play(buffer, programme.warp);
            played.source.connect(bus);
            stop = played.stop;
        } else {
            const [soonest, latest] = sampleConfig.repertoire.first;
            const due = context.currentTime + anyBetween(soonest, latest);
            repertoire = { kind: programme.kind, bus, due, playing: false, faint: false };
            for (const id of samplesFor(programme.kind, this.mood)) this.passingBuffer(id);
            stop = () => bus.disconnect();
        }
        level.connect(near).connect(dull).connect(panner).connect(this.room);
        let surface: AudioBufferSourceNode | undefined;
        if (hiss > 0) {
            surface = context.createBufferSource();
            surface.buffer = kind === 'gramophone' ? (this.crackle ??= crackleBuffer(context)) : this.noise.white;
            surface.loop = true;
            const band =
                kind === 'gramophone' ? filter(context, 'highpass', 900) : filter(context, 'bandpass', 2600, 0.6);
            surface
                .connect(band)
                .connect(gain(context, hiss * (kind === 'gramophone' ? 0.6 : 0.025)))
                .connect(level);
            surface.start(0, Math.random() * surface.buffer.duration);
        }
        level.gain.setTargetAtTime(1, context.currentTime, sampleConfig.fade / 3);
        const voice = {
            level,
            near,
            dull,
            panner,
            ...(repertoire && { repertoire }),
            ...(striker && { striker }),
            stop: () => {
                stop();
                surface?.stop();
            },
        };
        this.voices.set(key, voice);
        return voice;
    }

    /**
     * Sounds each blow of a machine as it lands: its own recording, never quite at one pitch, and a low tone under it.
     * A blow missed while it was out of earshot is not made up for.
     */
    private strike(striker: Striker, { kind, programme, blows }: HeardEmitter, seconds: number): void {
        if (!blows) return;

        const blow = Math.floor(seconds * blows.rate + blows.phase);
        const isNew = blow === striker.struck + 1;
        striker.struck = blow;
        const buffer = isNew ? this.passingBuffer(programme.sample) : undefined;
        if (!buffer) return;

        const { context } = this;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = anyBetween(0.88, 0.96);
        source.connect(striker.bus);
        source.start();
        const { weight }: EmitterTuning = sampleConfig.emitters[kind];
        if (weight)
            thump(context, (node) => node.connect(striker.bus), { frequency: weight, seconds: 0.5, level: 0.9 });
    }

    /**
     * Starts a carousel's next tune once it is due, unless it waits for a piece of music: another than the last,
     * played through once, and then silence for a while.
     */
    private takeUpTune(repertoire: Repertoire, held: boolean): void {
        const now = this.context.currentTime;
        if (held || repertoire.playing || now < repertoire.due) return;

        const tunes = samplesFor(repertoire.kind, this.mood);
        const id = anyOf(tunes.length > 1 ? tunes.filter((tune) => tune !== repertoire.last) : tunes);
        const buffer = this.passingBuffer(id);
        if (!buffer) return;

        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 1 - sampleConfig.warp.slowest * sampleConfig.moods[this.mood].warp;
        source.connect(repertoire.bus);
        source.onended = () => {
            const [soonest, latest] = sampleConfig.repertoire.rest;
            repertoire.playing = false;
            repertoire.due = this.context.currentTime + anyBetween(soonest, latest);
        };
        source.start();
        repertoire.last = id;
        repertoire.playing = true;
        repertoire.faint = Math.random() < sampleConfig.repertoire.faint.odds;
    }

    /**
     * The share of its level a bed is heard at now: all of it, unless it swells and falls back, or is of birds or
     * insects, which sing as much as `birdsong` leaves them.
     */
    private shareOf(kind: DistantBedKind, birdsong: number): number {
        if (kind === 'birds' || kind === 'insects') return birdsong;

        const swell = sampleConfig.distant.swells[kind];
        if (!swell) return 1;

        const now = this.context.currentTime;
        let held = this.swells.get(kind);
        if (!held || now >= held.until) {
            held = { share: anyOf(swell.levels), until: now + anyBetween(swell.seconds[0], swell.seconds[1]) };
            this.swells.set(kind, held);
        }
        return held.share;
    }

    /** A few seconds of whispering from somewhere close by, coming and going. */
    private whisper(mood: Mood): void {
        const choices = samplesFor('whispers', mood);
        const buffer = this.passingBuffer(choices[Math.floor(Math.random() * choices.length)]);
        if (!buffer) return;

        const { context } = this;
        const now = context.currentTime;
        const { level, seconds, distance } = sampleConfig.whisper;
        const length = Math.min(buffer.duration - 2 * loopPadding, anyBetween(seconds[0], seconds[1]));
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 1 - sampleConfig.warp.slowest * sampleConfig.moods[mood].warp * Math.random();
        const away = anyBetween(distance[0], distance[1]);
        const envelope = gain(context, 0);
        envelope.gain.setTargetAtTime(level / (1 + away * 0.3), now, length / 6);
        envelope.gain.setTargetAtTime(0, now + length * 0.65, length / 8);
        source
            .connect(filter(context, 'lowpass', 7000 / (1 + away * 0.25)))
            .connect(envelope)
            .connect(this.passing.place(anyBetween(-Math.PI, Math.PI), anyBetween(-0.1, 0.25), length + 0.5))
            .connect(this.room);
        source.start(now, anyBetween(loopPadding, buffer.duration - length - loopPadding), length + 0.5);
        this.whisperEnds = Math.max(this.whisperEnds, now + length);
    }

    /**
     * Keeps each bed heard far off as loud as the zone has it, the birds as loud again as the mood has them.
     * A bed crossfades to another recording of its kind when the mood no longer suits the one playing: crows
     * where it darkens, songbirds where it lifts. A bed the zone does not hear fades away.
     */
    private hearBeds(distant: DistantSounds, mood: Mood, birdsong: number): void {
        const now = this.context.currentTime;
        const { bedLevel } = sampleConfig.distant;
        for (const kind of distantBedKinds) {
            const birds = kind === 'birds' ? sampleConfig.moods[mood].birds : 1;
            const loudness = bedLevel * (distant.beds[kind] ?? 0) * birds;
            const playing = this.beds.get(kind);
            if (loudness <= 0) {
                if (playing) this.fadeBed(kind, playing);
                this.bedMoods.delete(kind);
                this.bedsWanted.delete(kind);
                continue;
            }
            if (mood !== this.bedMoods.get(kind)) {
                this.bedMoods.set(kind, mood);
                const suited = samplesFor(kind, mood);
                if (suited.length > 0 && !(playing && suited.includes(playing.id)))
                    this.bedsWanted.set(kind, anyOf(suited));
            }
            const wantedId = this.bedsWanted.get(kind);
            const wanted = wantedId && this.passingBuffer(wantedId);
            if (wantedId && wanted) {
                if (playing) this.fadeBed(kind, playing);
                this.beds.set(kind, this.startBed(kind, wantedId, wanted));
                this.bedsWanted.delete(kind);
            }
            const swelling = sampleConfig.distant.swells[kind] ? 6 : 2;
            this.beds.get(kind)?.level.gain.setTargetAtTime(loudness * this.shareOf(kind, birdsong), now, swelling);
        }
    }

    private startBed(kind: DistantBedKind, id: SampleId, buffer: AudioBuffer): DistantBed {
        const { source, stop } = this.play(buffer, 0);
        const level = gain(this.context, 0);
        const somewhere = new Somewhere(this.context);
        source.connect(filter(this.context, 'lowpass', sampleConfig.distant.bedBands[kind])).connect(level);
        level.connect(somewhere.panner).connect(this.far);
        return { id, level, somewhere, stop };
    }

    private fadeBed(kind: DistantBedKind, bed: DistantBed): void {
        bed.level.gain.setTargetAtTime(0, this.context.currentTime, 1.5);
        window.setTimeout(bed.stop, 8000);
        if (this.beds.get(kind) === bed) this.beds.delete(kind);
    }

    /**
     * Now and then, as many times a minute as the zone has it, something far off: one of the calls the zone
     * hears that has a recording suited to the mood. `place` names the zone and the mood; as it changes, the
     * calls it hears load ahead.
     */
    private hearCalls(place: string, distant: DistantSounds, mood: Mood): void {
        if (place !== this.callPlace) {
            this.callPlace = place;
            this.callOdds = {};
            for (const [kind, odds] of typedEntries(distant.calls)) {
                const suited = samplesFor(kind, mood);
                if (suited.length === 0) continue;

                this.callOdds[kind] = odds;
                for (const id of suited) this.passingBuffer(id);
            }
        }
        const now = this.context.currentTime;
        const perSecond = distant.callsPerMinute / 60;
        if (perSecond <= 0 || Object.keys(this.callOdds).length === 0) {
            this.nextCall = undefined;
            return;
        }
        if (this.nextCall === undefined) this.nextCall = now + nextInterval(perSecond);
        if (now < this.nextCall) return;

        this.nextCall = now + nextInterval(perSecond);
        if (this.spared) return;

        const kind = new SeededRandom(randomSeed()).weighted(this.callOdds);
        if (this.underMusic && heldUnderMusic(kind)) return;
        if (kind === 'organ' && now < this.organEnds) return;

        const seconds = this.call(anyOf(samplesFor(kind, mood)));
        if (kind === 'organ') this.organEnds = now + seconds;
    }

    /**
     * One call from somewhere around, at a distance between its nearest and its farthest. Returns how long it
     * sounds, in seconds.
     */
    private call(id: SampleId): number {
        const buffer = this.passingBuffer(id);
        if (!buffer) return 0;

        const { context } = this;
        const { level, faintest, hertz } = sampleConfig.distant.call;
        const away = Math.random();
        const source = context.createBufferSource();
        source.buffer = buffer;
        const speed = anyBetween(0.95, 1.04);
        source.playbackRate.value = speed;
        source
            .connect(filter(context, 'lowpass', lerp(hertz[0], hertz[1], away)))
            .connect(gain(context, level * lerp(1, faintest, away)))
            .connect(this.passing.place(anyBetween(-Math.PI, Math.PI), anyBetween(0, 0.2), buffer.duration / speed))
            .connect(this.calls);
        source.start();
        return buffer.duration / speed;
    }
}
