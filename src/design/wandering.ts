import type { Dreamer } from '../types/dreamer';
import type { ChunkCoordinates } from '../types/world';
import { type JourneyPlan, placeOf } from './journey';

/**
 * How curious the dreamer is: whether they stray down the blind ways off the band, or keep to the way on.
 * Stepping into a dead end strays down it, and walking `keptBeyond` chunks past the room its door opens
 * from without having stepped in keeps to the way. Each dead end is answered once, by its door's edge, but
 * one kept to and strayed down later counts as strayed.
 */
export const wanderingConfig = {
    /** Chunks along the band past a dead end's door at which it counts as walked past. */
    keptBeyond: 3,
} as const;

/**
 * Answers the dead ends the dreamer has met in stepping into `here`, from `previousAlong` chunks along the
 * band, into `dreamer.ways`. Returns how far along the band `here` lies, to pass in next time, or
 * `previousAlong` where it lies off the band. A dead end walled off (`isOpen`) is never met, so never answered.
 */
export const answerWays = (
    plan: JourneyPlan,
    dreamer: Dreamer,
    here: ChunkCoordinates,
    previousAlong: number | undefined,
    isOpen: (entrance: string) => boolean = () => true,
): number | undefined => {
    const place = placeOf(plan, here);
    if (!place) return previousAlong;

    if (place.deadEnd !== undefined) {
        const { entrance } = plan.deadEnds[place.deadEnd];
        const answered = dreamer.ways.find((way) => way.entrance === entrance);
        if (answered?.answer === 'strayed') return previousAlong;

        dreamer.ways = [...dreamer.ways.filter((way) => way !== answered), { entrance, answer: 'strayed' }];
        return previousAlong;
    }
    if (previousAlong === undefined || place.along <= previousAlong) return place.along;

    for (const { entrance, from } of plan.deadEnds) {
        const passed = (placeOf(plan, from)?.along ?? Number.NEGATIVE_INFINITY) + wanderingConfig.keptBeyond;
        const met = passed > previousAlong && passed <= place.along;
        if (met && isOpen(entrance) && !dreamer.ways.some((way) => way.entrance === entrance))
            dreamer.ways.push({ entrance, answer: 'kept' });
    }
    return place.along;
};
