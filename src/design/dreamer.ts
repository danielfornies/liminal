import { typedEntries } from '../shared/objects';
import type { Dreamer, Tone } from '../types/dreamer';
import { type Mood, moods } from '../types/moods';
import { insistenceOf } from './knocking';

/**
 * The dream leans towards how it is walked. Each sign of it, a door opened or passed, running, standing
 * still, holding something in view, leans the wings not yet built towards some moods, and through their
 * moods towards the rooms, lamps, oddities, music and unease that suit them. Signs fade as the walk goes
 * on, so the dream follows how the dreamer walks now. It reads what the dreamer did, never a guess at what
 * they feel, so the same world walked the same way is the same dream.
 */
export const dreamerConfig = {
    /** Faster than this, in metres a second, the dreamer is running: a walk is 1.55, a run 2.2. */
    rushingSpeed: 1.85,
    /** Slower than this, or sitting, they linger. */
    lingeringSpeed: 0.3,
    /**
     * What holds the eye: a sight with a tone between `nearest` and `furthest` metres off (and its own
     * radius more), within its radius and `slack` metres of the middle of the view, the eyes no more than
     * `steepest` radians above or below the horizon, held `settleSeconds` before it counts.
     */
    gaze: { nearest: 0.6, furthest: 9, slack: 0.3, steepest: 0.7, settleSeconds: 1.5 },
    /**
     * How a dreamer who flees is answered: each step of fleeing makes a door shutting behind them `doorShut`
     * times likelier again, and from `locksFrom` steps on, the door shut stays shut.
     */
    fleeing: { doorShut: 1.5, locksFrom: 3 },
    /** Seconds over which time spent running, standing still or looking fades to a third. */
    fadeSeconds: 480,
    /** How much a knock answered counts, by how many answers ago: the latest first. */
    knockRecency: [1, 0.6, 0.35, 0.2],
    /** Seconds of each that count as much as one knock answered. */
    perSign: { rushing: 90, lingering: 75, looking: 15 },
    /** How much the signs, all told, take to lean the dream as far as it goes. */
    full: 4,
    /** The odds, at most, that a wing takes a mood of the dreamer's rather than its own. */
    most: 0.65,
    /** What each sign leans towards, mood by mood. */
    leans: {
        opened: { serene: 1, hopeful: 1, curious: 0.6 },
        passed: { eerie: 1, creepy: 0.8, menacing: 0.5 },
        lingering: { serene: 0.8, dreamy: 0.8, solitary: 0.5 },
        rushing: { lonely: 0.8, solitary: 0.5, eerie: 0.5 },
        nostalgic: { melancholy: 1, dreamy: 0.6, serene: 0.3 },
        tender: { hopeful: 1, serene: 0.7 },
        wondrous: { dreamy: 1, curious: 0.8 },
        sombre: { melancholy: 0.9, lonely: 0.8 },
        dreadful: { creepy: 1, eerie: 0.8, menacing: 0.4 },
    } satisfies Record<'opened' | 'passed' | 'lingering' | 'rushing' | Tone, Partial<Record<Mood, number>>>,
} as const;

/**
 * Where the dream leans: `moods`, how strongly towards each, and `strength`, the odds a wing not yet built
 * takes one of them rather than its own, from 0 to `dreamerConfig.most`.
 */
export type Leaning = { moods: Partial<Record<Mood, number>>; strength: number };

export const freshDreamer = (): Dreamer => ({ knocks: [], looked: {}, rushing: 0, lingering: 0 });

/**
 * How hard the dreamer is fleeing, from 0 up to 4: one step for each knocking door walked past in a row
 * since the last opened, and one more while they have been running more than they have stood still.
 */
export const fleeingOf = (dreamer: Dreamer): number =>
    insistenceOf(dreamer) + (dreamer.rushing > Math.max(dreamerConfig.perSign.rushing, dreamer.lingering) ? 1 : 0);

/** Lets time spent running, standing still and looking fade by `deltaSeconds` of walking. */
export const fade = (dreamer: Dreamer, deltaSeconds: number): void => {
    const kept = Math.exp(-deltaSeconds / dreamerConfig.fadeSeconds);
    dreamer.rushing *= kept;
    dreamer.lingering *= kept;
    for (const [tone, seconds = 0] of typedEntries(dreamer.looked)) dreamer.looked[tone] = seconds * kept;
};

/** Where the dream leans, from what the dreamer has done. */
export const leaningOf = (dreamer: Dreamer): Leaning => {
    const { leans, perSign, knockRecency, full, most } = dreamerConfig;
    const signs: [keyof typeof leans, number][] = [
        ['rushing', dreamer.rushing / perSign.rushing],
        ['lingering', dreamer.lingering / perSign.lingering],
        ...typedEntries(dreamer.looked).map(([tone, seconds = 0]): [Tone, number] => [tone, seconds / perSign.looking]),
        ...dreamer.knocks
            .slice(-knockRecency.length)
            .reverse()
            .map(({ answer }, index): [keyof typeof leans, number] => [answer, knockRecency[index]]),
    ];
    const toward: Partial<Record<Mood, number>> = {};
    let total = 0;
    for (const [sign, amount] of signs) {
        total += amount;
        const lean: Partial<Record<Mood, number>> = leans[sign];
        for (const [mood, weight = 0] of typedEntries(lean)) toward[mood] = (toward[mood] ?? 0) + weight * amount;
    }
    return { moods: toward, strength: Math.min(1, total / full) * most };
};

/** The odds of each mood, `odds`, turned towards `leaning`: only moods both allow stay. */
export const leanedOdds = (odds: Partial<Record<Mood, number>>, leaning: Leaning): Partial<Record<Mood, number>> =>
    Object.fromEntries(moods.map((mood) => [mood, (odds[mood] ?? 0) * (leaning.moods[mood] ?? 0)]));
