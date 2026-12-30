import { clamp, lerp } from '../shared/math';
import type { Mood, MoodTint } from '../types/moods';
import type { ChunkRecord, ZoneId } from '../types/world';

/**
 * How firmly its mood has hold of a room, from 0 to 1. A plausible place keeps its own light, its own ceilings and its
 * furniture on the floor, whatever its mood. As the dream frays, the uncanny moods take hold of all of it: the air
 * (`moodAir.ts`), the lamps, the weather, how high the room stands, the props and what is strange in it (`moodBends.ts`).
 */
export const holdConfig = {
    /** How far each mood takes a room from the ordinary, where the world frays all the way. */
    reach: {
        serene: 0.1,
        hopeful: 0,
        solitary: 0.3,
        curious: 0.45,
        lonely: 0.45,
        melancholy: 0.55,
        dreamy: 0.95,
        eerie: 1,
        creepy: 1,
        menacing: 1,
    } satisfies Record<Mood, number>,
    /** The share of its reach a mood has already where the world is plausible. */
    plausible: 0.25,
    /** Added in the last room of a dead end, against its mood's reach. */
    deadEnd: 0.25,
    /** Less than this is not worth telling from none. */
    least: 0.05,
    /** Places that are the end of the way there already: hell looks as it does because of its mood. */
    past: ['hell', 'fallenSky'] satisfies readonly ZoneId[] as readonly ZoneId[],
} as const;

/** How far a mood, coloured by the dream as `tint` says, takes a room from the ordinary. */
const reachOf = (mood: Mood, tint?: MoodTint): number =>
    tint ? lerp(holdConfig.reach[mood], holdConfig.reach[tint.mood], tint.share) : holdConfig.reach[mood];

/**
 * The hold a room of `record` is built with, in a wing as strange as `strangeness`: to the hundredth, so that whole wings
 * share one air. Undefined where its mood has none.
 */
export const moodHold = (
    { zone, mood, tint, deadEnd }: Pick<ChunkRecord, 'zone' | 'mood' | 'tint' | 'deadEnd'>,
    strangeness: number,
): number | undefined => {
    if (!mood || holdConfig.past.includes(zone)) return undefined;

    const { plausible, deadEnd: more, least } = holdConfig;
    const share = clamp(lerp(plausible, 1, strangeness) + (deadEnd ? more : 0), 0, 1);
    const hold = Math.round(reachOf(mood, tint) * share * 100) / 100;
    return hold >= least ? hold : undefined;
};
