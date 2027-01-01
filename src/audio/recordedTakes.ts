import { typedKeys } from '../shared/objects';
import { hashUnit } from '../shared/random';
import { servedUrl } from '../shared/served';
import type { Output } from './soundEvents';
import { unpacked } from './unpacking';

/** A take sounds from where it first comes within this many dB of its loudest, to where it last does. */
const onsetBelowPeak = 30;
const endBelowPeak = 50;
/** Seconds kept before the first onset, so its rise is not cut. */
const leadSeconds = 0.004;

/**
 * Where each take lies in a set's samples, `slotSeconds` apart, to where it has died away. The encoder's lead-in
 * shifts every take a little later in its slot, all by as much, so they all start as far in as the first of them
 * to sound does: the heels the import laid at one moment of their takes stay there, and a walk keeps its beat.
 */
export const takeRanges = (
    samples: Float32Array,
    sampleRate: number,
    slotSeconds: number,
): { start: number; end: number }[] => {
    const slot = Math.round(slotSeconds * sampleRate);
    const sounding: { from: number; onset: number; end: number }[] = [];
    for (let from = 0; from + slot / 2 < samples.length; from += slot) {
        const to = Math.min(samples.length, from + slot);
        let peak = 0;
        for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(samples[i]));
        if (peak === 0) continue;

        const threshold = peak * 10 ** (-onsetBelowPeak / 20);
        let onset = from;
        while (Math.abs(samples[onset]) < threshold) onset++;
        const quiet = peak * 10 ** (-endBelowPeak / 20);
        let end = to;
        while (Math.abs(samples[end - 1]) < quiet) end--;
        sounding.push({ from, onset, end });
    }
    const earliest = Math.min(...sounding.map(({ from, onset }) => onset - from));
    const start = Math.max(0, earliest - Math.round(leadSeconds * sampleRate));
    return sounding.map(({ from, end }) => ({ start: from + start, end }));
};

const split = (context: BaseAudioContext, sprite: AudioBuffer, slotSeconds: number): AudioBuffer[] => {
    const samples = sprite.getChannelData(0);
    return takeRanges(samples, sprite.sampleRate, slotSeconds).map(({ start, end }) => {
        const take = context.createBuffer(1, end - start, sprite.sampleRate);
        take.copyToChannel(samples.subarray(start, end), 0);
        return take;
    });
};

/** How a take is played: `rate` speeds and raises it, `brightness` is the lowpass it is heard through in Hz. */
export type TakePlayback = {
    rate: number;
    level: number;
    brightness: number;
    pan: number;
    reverb: number;
    /** Seconds from now until it sounds. */
    delay?: number;
    /** Seconds over which it swells to its level, taking the edge off its first knock. */
    swell?: number;
    /** From `after` seconds in, what is left of it sinks to `share` of its level over about `seconds`. */
    sink?: { after: number; share: number; seconds: number };
    /** How much more, in dB, of its lowest notes is heard. */
    weight?: number;
};

/** The notes below which a take's `weight` lies, in hertz. */
const weightBelow = 170;

/**
 * Sets of recorded takes, each a file of them laid `slotSeconds` apart in a folder of `public/sounds/`. A set loads the
 * first time it is wanted, or once it is asked to be {@link ready}. Until it arrives, its sounds are silent.
 */
export class RecordedTakes<Id extends string> {
    private readonly takes = new Map<Id, AudioBuffer[]>();
    /** The takes given lately, the last one last. */
    private readonly heard = new Map<Id, number[]>();
    private readonly asked = new Set<Id>();

    constructor(
        private readonly context: BaseAudioContext,
        private readonly folder: string,
        private readonly sets: Readonly<Record<Id, { slotSeconds: number }>>,
    ) {}

    /** Has the set `id` loaded, ahead of its first take. */
    ready(id: Id): void {
        if (this.asked.has(id)) return;

        this.asked.add(id);
        void this.load(id);
    }

    /** Has every set loaded in turn, one every `seconds`, so that what each leaves behind is given back before the next. */
    readyInTurn(seconds: number): void {
        const waiting = typedKeys(this.sets).filter((id) => !this.asked.has(id));
        if (!waiting.length || this.context.state === 'closed') return;

        this.ready(waiting[0]);
        setTimeout(() => this.readyInTurn(seconds), seconds * 1000);
    }

    /** A take of `id` at random, none of the half heard most lately; nothing while the set is still loading. */
    pick(id: Id): AudioBuffer | undefined {
        this.ready(id);
        const takes = this.takes.get(id);
        if (!takes?.length) return undefined;

        const lately = (this.heard.get(id) ?? []).slice(-Math.floor(takes.length / 2));
        const rested = [...takes.keys()].filter((index) => !lately.includes(index));
        const index = rested[Math.floor(Math.random() * rested.length)];
        this.heard.set(id, [...lately, index]);
        return takes[index];
    }

    /** The take of `id` that the thing named `key` always sounds with; nothing while the set is still loading. */
    takeOf(id: Id, key: string): AudioBuffer | undefined {
        this.ready(id);
        const takes = this.takes.get(id);
        return takes?.[Math.floor(hashUnit(key, id) * takes.length)];
    }

    /** Plays `take` once through `output`. Returns the gain it is heard through, to quieten it before it ends. */
    play(take: AudioBuffer, output: Output, playback: TakePlayback): GainNode {
        const { context } = this;
        const start = context.currentTime + (playback.delay ?? 0);
        const source = context.createBufferSource();
        source.buffer = take;
        source.playbackRate.value = playback.rate;
        const dull = context.createBiquadFilter();
        dull.type = 'lowpass';
        dull.frequency.value = Math.min(playback.brightness, context.sampleRate / 2);
        dull.Q.value = 0.5;
        const level = context.createGain();
        const { swell = 0, sink, weight = 0 } = playback;
        level.gain.setValueAtTime(swell ? 0 : playback.level, start);
        if (swell) level.gain.linearRampToValueAtTime(playback.level, start + swell);
        if (sink) level.gain.setTargetAtTime(playback.level * sink.share, start + sink.after, sink.seconds);
        const low = context.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = weightBelow;
        low.gain.value = weight;
        source.connect(dull).connect(low).connect(level);
        output(level, playback.reverb, playback.pan);
        source.start(start);
        return level;
    }

    private async load(id: Id): Promise<void> {
        try {
            const response = await fetch(servedUrl(`sounds/${this.folder}/${id}.m4a`));
            const sprite = await unpacked(this.context, await response.arrayBuffer());
            this.takes.set(id, split(this.context, sprite, this.sets[id].slotSeconds));
        } catch (error) {
            console.error(`The recorded ${id} sounds did not load.`, error);
        }
    }
}
