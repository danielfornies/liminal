import { clamp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import type { Mood } from '../types/moods';
import type { EmitterKind, SampleKind, SoundEmitter } from '../types/samples';
import type { ZoneId } from '../types/world';
import { type SampleId, sampleLibrary } from './sampleLibrary';

/**
 * What a place of a mood lets be heard of the recorded sounds.
 *
 * - `whispers`: whispers a minute, from somewhere close by in the room.
 * - `broadcasts`: the chance a gramophone, radio or television in the room is playing, from 0 to 1.
 * - `crowds`: the chance a group of statues murmurs like a crowd far off, from 0 to 1.
 * - `haunted`: the chance something that sounds whispers instead, from 0 to 1.
 * - `birds`: how loud the distant birds are, from 0 to 1, against the zone's own `birds`.
 * - `warp`: how worn what plays sounds, from 0 (true) to 1 (slowed, wavering and sunk in pitch).
 */
export type MoodSamples = {
    whispers: number;
    broadcasts: number;
    crowds: number;
    haunted: number;
    birds: number;
    warp: number;
};

/**
 * How something that sounds is heard: the odds of what it plays, its `level` beside it, the `reach` in metres
 * it is heard over, the band in hertz its little speaker or the distance leaves, and how loud the `hiss` of
 * its needle or its static is, against its programme. The music gives way to it as far as its `presence`,
 * from 0 to 1 (see `musicConfig.giveWay`).
 */
export type EmitterVoice = {
    plays: Partial<Record<SampleKind, number>>;
    level: number;
    reach: number;
    band: readonly [number, number];
    hiss: number;
    presence: number;
};

/** The recorded sounds: what each mood lets be heard, how each thing sounds, and where the birds are. */
export const sampleConfig = {
    moods: {
        serene: { whispers: 0, broadcasts: 0.6, crowds: 0.35, haunted: 0, birds: 1, warp: 0 },
        dreamy: { whispers: 0.2, broadcasts: 0.8, crowds: 0.7, haunted: 0.05, birds: 0.8, warp: 0.35 },
        curious: { whispers: 0, broadcasts: 0.7, crowds: 0.6, haunted: 0, birds: 0.8, warp: 0.1 },
        hopeful: { whispers: 0, broadcasts: 0.6, crowds: 0.5, haunted: 0, birds: 1, warp: 0 },
        solitary: { whispers: 0, broadcasts: 0.45, crowds: 0.3, haunted: 0, birds: 0.7, warp: 0.05 },
        lonely: { whispers: 0.1, broadcasts: 0.6, crowds: 0.55, haunted: 0, birds: 0.5, warp: 0.15 },
        melancholy: { whispers: 0.1, broadcasts: 0.85, crowds: 0.6, haunted: 0, birds: 0.6, warp: 0.3 },
        eerie: { whispers: 0.8, broadcasts: 0.7, crowds: 0.85, haunted: 0.25, birds: 0.35, warp: 0.6 },
        creepy: { whispers: 1.6, broadcasts: 0.65, crowds: 0.75, haunted: 0.5, birds: 0.2, warp: 0.8 },
        menacing: { whispers: 0.5, broadcasts: 0.4, crowds: 0.5, haunted: 0.3, birds: 0.15, warp: 0.7 },
    } satisfies Record<Mood, MoodSamples>,
    emitters: {
        gramophone: { plays: { song: 1 }, level: 0.5, reach: 14, band: [180, 4200], hiss: 0.5, presence: 1 },
        radio: { plays: { song: 3, crowd: 1 }, level: 0.4, reach: 12, band: [380, 3000], hiss: 0.8, presence: 1 },
        television: {
            plays: { song: 2, crowd: 2 },
            level: 0.35,
            reach: 12,
            band: [280, 3600],
            hiss: 1,
            presence: 1,
        },
        statues: { plays: { crowd: 1 }, level: 0.32, reach: 18, band: [120, 1500], hiss: 0, presence: 0.6 },
    } satisfies Record<EmitterKind, EmitterVoice>,
    /** Statues that stand together murmur as one: at least `least` of them, each within `reach` metres of another. */
    statueGroup: { least: 2, reach: 5 },
    /** How many things are heard sounding at once, the nearest first. */
    voices: 4,
    /** Seconds a thing takes to fade in as it comes into reach, or out as it leaves. */
    fade: 1.5,
    /**
     * The distant birds: how loud they are at their loudest, and how much of them each zone hears. Indoors
     * they are dulled below `indoorHertz`, as if through a window a long way off.
     */
    birds: {
        level: 0.22,
        indoorHertz: 1100,
        zones: {
            spa: 0.15,
            service: 0,
            nightPools: 0.1,
            sauna: 0.1,
            poolrooms: 0.2,
            office: 0.05,
            hotel: 0.1,
            palace: 0.15,
            brutalist: 0.1,
            parking: 0.05,
            arcade: 0,
            street: 0.6,
            alley: 0.4,
            megablock: 0.4,
            sewer: 0,
            amberHalls: 0.15,
            field: 1,
            desert: 0.3,
            canyon: 0.5,
            forest: 1,
            cave: 0,
            megastructure: 0.05,
            furnitureStore: 0.05,
            fair: 0.6,
            bedroom: 0,
            realBedroom: 0,
            house: 0,
        } satisfies Record<ZoneId, number>,
    },
    /**
     * One whisper: its loudest, how long it lasts in seconds, how far off it is in metres, and how far the
     * music gives way to it while it lasts.
     */
    whisper: { level: 0.16, seconds: [2.5, 6] as const, distance: [0.8, 5] as const, presence: 1 },
    /** At full `warp`: how far the playback slows, and how much its speed wavers, as shares of its speed. */
    warp: { slowest: 0.09, waver: 0.012 },
} as const;

/**
 * The samples of `kind` that suit a place of `mood`: those that carry the mood if any does, otherwise those
 * kept for no mood in particular.
 */
export const samplesFor = (kind: SampleKind, mood: Mood): SampleId[] => {
    const ofKind = sampleLibrary.filter((sample) => sample.kind === kind);
    const moodsOf = (sample: (typeof ofKind)[number]): readonly Mood[] | undefined =>
        'moods' in sample ? sample.moods : undefined;
    const carrying = ofKind.filter((sample) => moodsOf(sample)?.includes(mood));
    const general = ofKind.filter((sample) => !moodsOf(sample));
    return (carrying.length > 0 ? carrying : general.length > 0 ? general : ofKind).map((sample) => sample.id);
};

/**
 * How much the music gives way to something of `kind` playing `distance` metres off: its full `presence`
 * within half its reach, falling to nothing at the edge of it.
 */
export const presenceOf = (kind: EmitterKind, distance: number): number => {
    const { presence, reach } = sampleConfig.emitters[kind];
    return presence * clamp(2 * (1 - distance / reach), 0, 1);
};

/** What something plays: a sample of a kind, and how worn it sounds (see {@link MoodSamples}). */
export type Programme = { sample: SampleId; kind: SampleKind; warp: number };

/**
 * What `emitter` plays in a room of `mood`, or nothing if it is silent there. Settled by where it stands,
 * so a radio left playing is still playing the same song when the player comes back.
 */
export const programmeOf = (seed: number, emitter: SoundEmitter, mood: Mood): Programme | undefined => {
    const [x, y, z] = emitter.position.map((metres) => Math.round(metres * 100));
    const random = new SeededRandom(hash(seed, 'emitter', emitter.kind, x, y, z));
    const traits = sampleConfig.moods[mood];
    if (!random.chance(emitter.kind === 'statues' ? traits.crowds : traits.broadcasts)) return undefined;

    const kind = random.chance(traits.haunted)
        ? 'whispers'
        : random.weighted(sampleConfig.emitters[emitter.kind].plays);
    const samples = samplesFor(kind, mood);
    return samples.length > 0 ? { sample: random.pick(samples), kind, warp: traits.warp } : undefined;
};
