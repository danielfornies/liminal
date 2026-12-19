import type { SampleId } from '../design/sampleLibrary';
import { type Programme, presenceOf, sampleConfig, samplesFor } from '../design/samples';
import { zones } from '../design/zones';
import { clamp, lerp } from '../shared/math';
import type { Mood } from '../types/moods';
import type { EmitterKind } from '../types/samples';
import type { ZoneId } from '../types/world';
import { filter, gain, type NoiseBank } from './soundBeds';
import { nextInterval, type Output, type Placement } from './soundEvents';

/**
 * Something sounding within earshot: what it plays, where it is as the player hears it, and how far off in
 * metres. `key` tells it from the others from one frame to the next.
 */
export type HeardEmitter = { key: string; kind: EmitterKind; programme: Programme; at: Placement; distance: number };

/** One thing playing: its sound, how loud and where it is heard, and how to stop it. */
type EmitterVoice = {
    level: GainNode;
    near: GainNode;
    dull: BiquadFilterNode;
    panner: StereoPannerNode;
    stop: () => void;
};

/** The bed of distant birds: which recording, how loud, and how dulled. */
type BirdBed = { id: SampleId; level: GainNode; dull: BiquadFilterNode; stop: () => void };

/**
 * AAC files open with a little silence the encoder primes itself with, and end padded with more. Loops skip
 * this much at either end, so a bed never drops out as it comes round.
 */
const primingSeconds = 0.06;

const between = (low: number, high: number): number => lerp(low, high, Math.random());

const sourceOf = (id: SampleId): string => `${import.meta.env.BASE_URL}sounds/${id}.m4a`;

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
 * and televisions left playing, groups of statues murmuring like a crowd far off, whispers close by, and
 * birds in the distance. Each recording loads the first time it is wanted; until then it is not heard.
 */
export class RecordedSounds {
    /** Through these everything here reaches the mix, so an uneasy hush drains it with the rest. */
    readonly buses: readonly GainNode[];
    private readonly room: GainNode;
    private readonly open: GainNode;
    private readonly buffers = new Map<SampleId, AudioBuffer>();
    private readonly asked = new Set<SampleId>();
    private readonly voices = new Map<string, EmitterVoice>();
    private crackle?: AudioBuffer;
    private birds?: BirdBed;
    private birdMood?: Mood;
    /** The birds to crossfade to once their recording has loaded. */
    private birdsWanted?: SampleId;
    private nextWhisper?: number;
    /** When the whisper now heard falls silent, in the context's seconds. */
    private whisperEnds = 0;
    /** How much the music gives way to the nearest thing playing, as `hear` last found it. */
    private playing = 0;

    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        output: Output,
    ) {
        this.room = gain(context, 1);
        this.open = gain(context, 1);
        output(this.room, 0.8);
        output(this.open, 0.15);
        this.buses = [this.room, this.open];
    }

    /**
     * How much the music should give way to what is heard here now, from 0 to 1: a whisper, or something
     * playing near enough to listen to. The birds are a bed, and never count.
     */
    get presence(): number {
        const whispering = this.context.currentTime < this.whisperEnds ? sampleConfig.whisper.presence : 0;
        return Math.max(whispering, this.playing);
    }

    /** Lets whispers come and the birds sing as the place's mood and zone have them. */
    update(zone: ZoneId, mood: Mood): void {
        const now = this.context.currentTime;
        const perSecond = sampleConfig.moods[mood].whispers / 60;
        if (perSecond <= 0) {
            this.nextWhisper = undefined;
        } else if (this.nextWhisper === undefined) {
            this.nextWhisper = now + nextInterval(perSecond);
            for (const id of samplesFor('whispers', mood)) this.buffer(id);
        } else if (now >= this.nextWhisper) {
            this.whisper(mood);
            this.nextWhisper = now + nextInterval(perSecond);
        }
        this.singBirds(zone, mood);
    }

    /** Plays what is sounding within earshot, fading in what has come into reach and out what has left it. */
    hear(heard: readonly HeardEmitter[]): void {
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

            this.playing = Math.max(this.playing, presenceOf(each.kind, each.distance));
            const { level, reach, band } = sampleConfig.emitters[each.kind];
            voice.near.gain.setTargetAtTime(level * each.at.level, now, 0.08);
            voice.panner.pan.setTargetAtTime(each.at.pan, now, 0.08);
            voice.dull.frequency.setTargetAtTime(band[1] * clamp(1.2 - each.distance / reach, 0.3, 1), now, 0.2);
        }
    }

    /** The sound of `id`, once it has loaded; the first asking starts the load. */
    private buffer(id: SampleId): AudioBuffer | undefined {
        if (!this.asked.has(id)) {
            this.asked.add(id);
            fetch(sourceOf(id))
                .then((response) =>
                    response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.statusText)),
                )
                .then((data) => this.context.decodeAudioData(data))
                .then((decoded) => this.buffers.set(id, decoded))
                .catch(() => console.info(`Cannot play ${sourceOf(id)}`));
        }
        return this.buffers.get(id);
    }

    /**
     * `buffer` playing round and round from a random point, as if it had been playing a while, worn as far
     * as `warp` has it: slowed, its speed wavering like a tired motor.
     */
    private play(buffer: AudioBuffer, warp: number): { source: AudioBufferSourceNode; stop: () => void } {
        const { context } = this;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = primingSeconds;
        source.loopEnd = buffer.duration - primingSeconds;
        const speed = 1 - sampleConfig.warp.slowest * warp;
        source.playbackRate.value = speed;
        const wobble = context.createOscillator();
        wobble.frequency.value = between(0.3, 0.7);
        wobble.connect(gain(context, speed * sampleConfig.warp.waver * warp)).connect(source.playbackRate);
        source.start(0, between(primingSeconds, buffer.duration - primingSeconds));
        wobble.start();
        const stop = () => {
            source.stop();
            wobble.stop();
        };
        return { source, stop };
    }

    /** Starts something playing, silent at first; nothing yet if its recording has still to load. */
    private startEmitter({ key, kind, programme }: HeardEmitter): EmitterVoice | undefined {
        const buffer = this.buffer(programme.sample);
        if (!buffer) return undefined;

        const { context } = this;
        const { band, hiss } = sampleConfig.emitters[kind];
        const { source, stop } = this.play(buffer, programme.warp);
        const level = gain(context, 0);
        const near = gain(context, 0);
        const dull = filter(context, 'lowpass', band[1]);
        const panner = context.createStereoPanner();
        source.connect(filter(context, 'highpass', band[0])).connect(level);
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
            stop: () => {
                stop();
                surface?.stop();
            },
        };
        this.voices.set(key, voice);
        return voice;
    }

    /** A few seconds of whispering from somewhere close by, coming and going. */
    private whisper(mood: Mood): void {
        const choices = samplesFor('whispers', mood);
        const buffer = this.buffer(choices[Math.floor(Math.random() * choices.length)]);
        if (!buffer) return;

        const { context } = this;
        const now = context.currentTime;
        const { level, seconds, distance } = sampleConfig.whisper;
        const length = Math.min(buffer.duration - 2 * primingSeconds, between(seconds[0], seconds[1]));
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 1 - sampleConfig.warp.slowest * sampleConfig.moods[mood].warp * Math.random();
        const away = between(distance[0], distance[1]);
        const envelope = gain(context, 0);
        envelope.gain.setTargetAtTime(level / (1 + away * 0.3), now, length / 6);
        envelope.gain.setTargetAtTime(0, now + length * 0.65, length / 8);
        const panner = context.createStereoPanner();
        panner.pan.value = between(-0.9, 0.9);
        source
            .connect(filter(context, 'lowpass', 7000 / (1 + away * 0.25)))
            .connect(envelope)
            .connect(panner)
            .connect(this.room);
        source.start(now, between(primingSeconds, buffer.duration - length - primingSeconds), length + 0.5);
        this.whisperEnds = Math.max(this.whisperEnds, now + length);
    }

    /**
     * Keeps the distant birds as loud as the zone and the mood have them, crossfading to other birds when
     * the mood no longer suits those singing: crows where it darkens, songbirds where it lifts.
     */
    private singBirds(zone: ZoneId, mood: Mood): void {
        const now = this.context.currentTime;
        const { level, indoorHertz, zones: zoneBirds } = sampleConfig.birds;
        const loudness = level * zoneBirds[zone] * sampleConfig.moods[mood].birds;
        const indoors = zones[zone].enclosure === 'indoor';
        if (mood !== this.birdMood && loudness > 0) {
            this.birdMood = mood;
            const suited = samplesFor('birds', mood);
            if (!this.birds || !suited.includes(this.birds.id))
                this.birdsWanted = suited[Math.floor(Math.random() * suited.length)];
        }
        const wanted = this.birdsWanted && this.buffer(this.birdsWanted);
        if (this.birdsWanted && wanted) {
            this.fadeBirds(now);
            this.birds = this.startBirds(this.birdsWanted, wanted);
            this.birdsWanted = undefined;
        }
        if (!this.birds) return;

        this.birds.level.gain.setTargetAtTime(loudness, now, 2);
        this.birds.dull.frequency.setTargetAtTime(indoors ? indoorHertz : 12000, now, 2);
    }

    private startBirds(id: SampleId, buffer: AudioBuffer): BirdBed {
        const { source, stop } = this.play(buffer, 0);
        const level = gain(this.context, 0);
        const dull = filter(this.context, 'lowpass', 12000);
        source.connect(dull).connect(level).connect(this.open);
        return { id, level, dull, stop };
    }

    private fadeBirds(now: number): void {
        const fading = this.birds;
        if (!fading) return;

        fading.level.gain.setTargetAtTime(0, now, 1.5);
        window.setTimeout(fading.stop, 8000);
        this.birds = undefined;
    }
}
