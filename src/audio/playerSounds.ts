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
    wading: { slotSeconds: 0.9 },
    wadingDeep: { slotSeconds: 1.4 },
    breathing: { slotSeconds: 3 },
    panting: { slotSeconds: 1 },
} as const;

export type PlayerRecording = keyof typeof playerRecordings;

const playerRecordingIds = Object.keys(playerRecordings) as PlayerRecording[];

/** A take starts where it first comes within this many dB of its loudest, and ends where it last does. */
const onsetBelowPeak = 30;
const endBelowPeak = 50;
/** Seconds kept before a take's onset, so its first rise is not cut. */
const leadSeconds = 0.004;

/**
 * Where each take lies in a set's samples, `slotSeconds` apart: from just before it first sounds to where
 * it has died away. The encoder's lead-in shifts every take a little later in its slot, so both are found
 * rather than assumed.
 */
export const takeRanges = (
    samples: Float32Array,
    sampleRate: number,
    slotSeconds: number,
): { start: number; end: number }[] => {
    const slot = Math.round(slotSeconds * sampleRate);
    const ranges: { start: number; end: number }[] = [];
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
        ranges.push({ start: Math.max(from, onset - Math.round(leadSeconds * sampleRate)), end });
    }
    return ranges;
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
};

/** The recorded takes, loaded once audio starts; until a set arrives, its sounds are silent. */
export class PlayerSounds {
    private readonly context: AudioContext;
    private readonly takes = new Map<PlayerRecording, AudioBuffer[]>();
    private readonly lastPicked = new Map<PlayerRecording, number>();

    // Not a parameter property: `scripts/sounds/import.ts` reads this file with Node, which only strips types.
    constructor(context: AudioContext) {
        this.context = context;
        for (const id of playerRecordingIds) void this.load(id);
    }

    /** A take of `id` at random, never the one it gave last; nothing while the set is still loading. */
    pick(id: PlayerRecording): AudioBuffer | undefined {
        const takes = this.takes.get(id);
        if (!takes?.length) return undefined;

        const last = this.lastPicked.get(id) ?? -1;
        let index = Math.floor(Math.random() * (takes.length - (last >= 0 && takes.length > 1 ? 1 : 0)));
        if (last >= 0 && takes.length > 1 && index >= last) index++;
        this.lastPicked.set(id, index);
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
        level.gain.value = playback.level;
        source.connect(dull).connect(level);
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
