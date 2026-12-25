import type { Output } from './soundEvents';

/**
 * The player's own recorded sounds: footsteps on each kind of floor, steps through shallow water and legs
 * pushing through deeper water, and breathing, slow and deep or quick. Each set is
 * a file in `public/sounds/player/` of takes laid `slotSeconds` apart, cut from free recordings by
 * `scripts/sounds/import.ts`.
 */
export const playerRecordings = {
    tile: { slotSeconds: 0.8 },
    concrete: { slotSeconds: 0.8 },
    wood: { slotSeconds: 0.8 },
    carpet: { slotSeconds: 0.8 },
    metal: { slotSeconds: 1.2 },
    sand: { slotSeconds: 0.8 },
    gravel: { slotSeconds: 0.8 },
    grass: { slotSeconds: 0.8 },
    snow: { slotSeconds: 0.8 },
    ice: { slotSeconds: 0.8 },
    mud: { slotSeconds: 1 },
    wading: { slotSeconds: 0.9 },
    wadingDeep: { slotSeconds: 1.4 },
    breathing: { slotSeconds: 3 },
    panting: { slotSeconds: 1 },
} as const;

export type PlayerRecording = keyof typeof playerRecordings;

const playerRecordingIds = Object.keys(playerRecordings) as PlayerRecording[];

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

/** The recorded takes, loaded once audio starts; until a set arrives, its sounds are silent. */
export class PlayerSounds {
    private readonly context: AudioContext;
    private readonly takes = new Map<PlayerRecording, AudioBuffer[]>();
    /** The takes given lately, the last one last. */
    private readonly heard = new Map<PlayerRecording, number[]>();

    // Not a parameter property: `scripts/sounds/import.ts` reads this file with Node, which only strips types.
    constructor(context: AudioContext) {
        this.context = context;
        for (const id of playerRecordingIds) void this.load(id);
    }

    /** A take of `id` at random, none of the half heard most lately; nothing while the set is still loading. */
    pick(id: PlayerRecording): AudioBuffer | undefined {
        const takes = this.takes.get(id);
        if (!takes?.length) return undefined;

        const lately = (this.heard.get(id) ?? []).slice(-Math.floor(takes.length / 2));
        const rested = [...takes.keys()].filter((index) => !lately.includes(index));
        const index = rested[Math.floor(Math.random() * rested.length)];
        this.heard.set(id, [...lately, index]);
        return takes[index];
    }

    /** Plays `take` once through `output`. */
    play(take: AudioBuffer, output: Output, playback: TakePlayback): void {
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
    }

    private async load(id: PlayerRecording): Promise<void> {
        try {
            const response = await fetch(`${import.meta.env.BASE_URL}sounds/player/${id}.m4a`);
            const sprite = await this.context.decodeAudioData(await response.arrayBuffer());
            this.takes.set(id, split(this.context, sprite, playerRecordings[id].slotSeconds));
        } catch (error) {
            console.error(`The recorded ${id} sounds did not load.`, error);
        }
    }
}
