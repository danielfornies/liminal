import { lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { type UneaseKind, uneaseConfig } from './unease';

/**
 * How the dream learns which uneasy moments move the dreamer (played out by `world/Unease.ts`): what they did
 * as each one came is remembered by its kind, leans the odds of the next, and changes how it returns.
 */

/** What the dreamer did as a moment came: looked back, broke into a run, stopped short, or walked on. */
export const reactions = ['turned', 'ran', 'froze', 'ignored'] as const;
export type Reaction = (typeof reactions)[number];

/** How often a kind of moment met each reaction lately, each fading as the walk goes on. */
export type Learnt = Partial<Record<Reaction, number>>;

/** What the dream has learnt of each kind of moment, kept in the save. */
export type LearntReactions = Partial<Record<UneaseKind, Learnt>>;

/**
 * How a moment plays this time. `side` is -1 to the left and 1 to the right; `far` runs from 0, close by, to 1,
 * far off; `slow` stretches its timing; `extra` is how many more steps, breaths or knocks it has.
 */
export type Variation = { side: -1 | 1; far: number; slow: number; extra: number };

const learning = uneaseConfig.reactions;

/** Remembers how the dreamer met a moment of `kind`. */
export const learn = (learnt: LearntReactions, kind: UneaseKind, reaction: Reaction): void => {
    const met = (learnt[kind] ??= {});
    met[reaction] = (met[reaction] ?? 0) + 1;
};

/** Lets what was learnt fade by `deltaSeconds` of walking. */
export const fadeReactions = (learnt: LearntReactions, deltaSeconds: number): void => {
    const kept = Math.exp(-deltaSeconds / learning.fadeSeconds);
    for (const [kind, met = {}] of typedEntries(learnt)) {
        for (const [reaction, times = 0] of typedEntries(met)) {
            if (times * kept < learning.forgotten) delete met[reaction];
            else met[reaction] = times * kept;
        }
        if (!Object.keys(met).length) delete learnt[kind];
    }
};

/** How well a kind of moment works on the dreamer, from -1, always ignored, to 1; 0 while nothing is known. */
export const workingOf = (met: Learnt = {}): number => {
    const { ignored = 0, turned = 0, ran = 0, froze = 0 } = met;
    const moved = turned + ran + froze;
    return (moved - ignored) / (moved + ignored + learning.doubt);
};

/** How many times as often a kind of moment comes, for how it was met: always within `odds`. */
export const learntOdds = (met?: Learnt): number => {
    const working = workingOf(met);
    const [least, most] = learning.odds;
    return 1 + working * (working > 0 ? most - 1 : 1 - least);
};

/**
 * How a kind of moment plays this time. One that works on the dreamer comes from the other side than
 * `previous`, nearer or further, quicker or slower, and with another count; any other plays as it is.
 */
export const variationOf = (met: Learnt | undefined, previous?: Variation, random = Math.random): Variation => {
    const { changesFrom, near, far, quick, slow, extras } = learning.variation;
    const either = random() < 0.5;
    if (workingOf(met) < changesFrom) return { side: either ? -1 : 1, far: 0.5, slow: 1, extra: 0 };

    const within = ([low, high]: readonly [number, number]) => lerp(low, high, random());
    const comesNear = previous && previous.far !== 0.5 ? previous.far > 0.5 : random() < 0.5;
    const comesQuick = previous && previous.slow !== 1 ? previous.slow > 1 : random() < 0.5;
    const counts = extras.filter((extra) => extra !== previous?.extra);
    return {
        side: previous ? (previous.side === 1 ? -1 : 1) : either ? -1 : 1,
        far: within(comesNear ? near : far),
        slow: within(comesQuick ? quick : slow),
        extra: counts[Math.floor(random() * counts.length)],
    };
};

/** How wary the dreamer is after `deltaSeconds` more, having shown `signs` that they expect something. */
export const warinessAfter = (wary: number, deltaSeconds: number, signs: readonly Reaction[]): number => {
    const { fadeSeconds, signs: weights, most } = learning.wariness;
    const shown = signs.reduce((sum, sign) => sum + weights[sign], 0);
    return Math.min(most, wary * Math.exp(-deltaSeconds / fadeSeconds) + shown);
};

/**
 * Whether the dream holds its next moment back from a dreamer this `wary`, `overdue` seconds after the rest
 * since the last one ended: never for longer than `longestHold`.
 */
export const holdsBack = (wary: number, overdue: number): boolean =>
    wary >= learning.wariness.from && overdue < learning.wariness.longestHold;
