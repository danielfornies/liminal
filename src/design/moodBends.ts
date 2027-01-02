import type { Posture } from '../construction/sculpt/propDecay';
import { lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import type { Tone } from '../types/dreamer';
import type { Mood } from '../types/moods';
import type { ChunkRecord, ZoneId } from '../types/world';

/**
 * How a mood bends what a room is built of, where it has all the hold it can on it (`moodHold.ts`).
 *
 * - `ceilings` is how many times its usual height the room stands, and `fronts` the buildings round open ground. Never
 *   under 1, or a doorway would not fit. A room whose recipe raises it to a height of its own keeps that.
 * - `postures` are the odds of how a prop has left its place: no triangle is added, so it costs a frame nothing.
 * - `crooked` is how much likelier a thing on a nail hangs askew, and how many times as far.
 * - `tones` is how many times likelier what stirs each tone is among the strange things let in (`oddities.ts`) and the small
 *   things left about (`leftBehind.ts`): wonder in a dreamy place, dread in a creepy one.
 */
type MoodBend = {
    tones: Partial<Record<Tone, number>>;
    ceilings: number;
    fronts: number;
    postures: Partial<Record<Posture, number>>;
    crooked: { odds: number; far: number };
};

const straight: MoodBend = { tones: {}, ceilings: 1, fronts: 1, postures: {}, crooked: { odds: 0, far: 1 } };

const bendConfig = {
    /** The odds that any one prop has left its place where the hold is full. They rise with its square. */
    postureOdds: 0.34,
    /** Places that stand no higher for any mood: the amber halls carry their terraces right over the ceiling. */
    keepHeight: ['amberHalls', 'mall'] satisfies readonly ZoneId[] as readonly ZoneId[],
    moods: {
        serene: straight,
        hopeful: straight,
        solitary: { ...straight, tones: { sombre: 1.6 }, ceilings: 1.2, fronts: 1.08 },
        curious: {
            ...straight,
            tones: { wondrous: 2, tender: 1.4 },
            ceilings: 1.1,
            postures: { adrift: 1, leaning: 1 },
            crooked: { odds: 0.2, far: 1.2 },
        },
        lonely: {
            ...straight,
            tones: { sombre: 2.5, nostalgic: 2, dreadful: 0.6 },
            ceilings: 1.25,
            fronts: 1.1,
            postures: { sunken: 1 },
        },
        melancholy: {
            ...straight,
            tones: { nostalgic: 3, sombre: 3, dreadful: 0.4 },
            postures: { sunken: 2, leaning: 1 },
            crooked: { odds: 0.35, far: 1.3 },
        },
        // Everything a little too light.
        dreamy: {
            tones: { wondrous: 3, tender: 3, dreadful: 0.15 },
            ceilings: 1.5,
            fronts: 1.2,
            postures: { adrift: 1 },
            crooked: { odds: 0.3, far: 1.5 },
        },
        // Everything a little too far away, or on its way into the floor.
        eerie: {
            tones: { dreadful: 2.2, sombre: 2.2, wondrous: 0.7, tender: 0.5 },
            ceilings: 1.35,
            fronts: 1.2,
            postures: { sunken: 3, leaning: 1, adrift: 0.6 },
            crooked: { odds: 0.5, far: 1.6 },
        },
        creepy: {
            ...straight,
            tones: { dreadful: 5, tender: 0.3, wondrous: 0.35 },
            postures: { sunken: 1.5, leaning: 1.5 },
            crooked: { odds: 0.7, far: 2 },
        },
        menacing: {
            tones: { dreadful: 4, sombre: 1.4, tender: 0.15, wondrous: 0.5 },
            ceilings: 1.4,
            fronts: 1.25,
            postures: { leaning: 3, sunken: 1 },
            crooked: { odds: 0.6, far: 2.4 },
        },
    } satisfies Record<Mood, MoodBend> as Record<Mood, MoodBend>,
} as const;

type Held = Pick<ChunkRecord, 'mood' | 'hold'>;

/** How many times its usual height a room stands, or under the sky the fronts round it. */
export const tallnessOf = ({ zone, mood, hold }: Held & Pick<ChunkRecord, 'zone'>, isOutdoor: boolean): number => {
    if (!mood || !hold || bendConfig.keepHeight.includes(zone)) return 1;

    const { ceilings, fronts } = bendConfig.moods[mood];
    return lerp(1, isOutdoor ? fronts : ceilings, hold);
};

/** The odds that any one prop of a room has left its place, and of each way it may have. None where no mood bends it. */
export const posturesOf = ({ mood, hold }: Held): { odds: number; kinds: Partial<Record<Posture, number>> } => {
    const kinds = mood ? bendConfig.moods[mood].postures : {};
    return { odds: typedEntries(kinds).length ? bendConfig.postureOdds * (hold ?? 0) ** 2 : 0, kinds };
};

/** How much likelier than its set says a thing on a nail hangs askew in a room, and how many times as far. */
export const crookednessOf = ({ mood, hold = 0 }: Held): MoodBend['crooked'] => {
    const { odds, far } = (mood ? bendConfig.moods[mood] : straight).crooked;
    return { odds: odds * hold, far: lerp(1, far, hold) };
};

/** How many times likelier something that stirs `tone` is in a room, as its mood has hold of it. What stirs none is as likely as ever. */
export const toneLean = ({ mood, hold = 0 }: Held, tone: Tone | undefined): number =>
    mood && tone ? (bendConfig.moods[mood].tones[tone] ?? 1) ** hold : 1;
