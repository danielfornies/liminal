import { hash, SeededRandom } from '../shared/random';
import type { Dreamer } from '../types/dreamer';
import type { Mood } from '../types/moods';
import type { StatueMemory } from '../types/statue';
import { dreamerConfig } from './dreamer';
import { kindnessOf } from './dreamerStatue';
import type { ShipBound, waveManners } from './greatWave';

/**
 * How the last shore of a walk answers how it was walked: with a great wave calm and full of light for someone who faced what
 * the dream put before them, or a black one leaning over the beach for someone who fled it.
 */
export type WaveAnswer = 'faced' | 'fled';

/**
 * - `least` is how many more things they must have faced than fled, or fled than faced, for the shore to answer. Someone in
 *   between has a shore like any other.
 * - `moods` are the odds of each mood of the shore, `manners` its wave, and `ships` where the ship before that is bound.
 */
export const waveAnswerConfig = {
    least: 2,
    moods: { faced: { serene: 2, hopeful: 1 }, fled: { menacing: 2, creepy: 1 } },
    manners: { faced: 'radiant', fled: 'looming' },
    ships: { faced: 'home', fled: 'gone' },
} as const satisfies {
    least: number;
    moods: Record<WaveAnswer, Partial<Record<Mood, number>>>;
    manners: Record<WaveAnswer, keyof typeof waveManners>;
    ships: Record<WaveAnswer, ShipBound>;
};

/**
 * What the dreamer did most, over the whole walk. Each door that knocked counts once, opened or left knocking, and so does
 * each time they were kind to the statue of the dreamer or ran from it. Running more than they stood still, lately, counts once.
 */
export const walkedAs = (
    { knocks, rushing, lingering }: Dreamer,
    { answers = {} }: Pick<StatueMemory, 'answers'>,
): WaveAnswer | undefined => {
    const opened = knocks.filter(({ answer }) => answer === 'opened').length;
    const isRushing = rushing > Math.max(dreamerConfig.perSign.rushing, lingering);
    const faced = opened + kindnessOf(answers);
    const fled = knocks.length - opened + (answers.fled ?? 0) + (isRushing ? 1 : 0);
    if (Math.abs(faced - fled) < waveAnswerConfig.least) return undefined;

    return faced > fled ? 'faced' : 'fled';
};

/** The mood of a last shore that answers. */
export const answeringMood = (seed: number, answer: WaveAnswer): Mood =>
    new SeededRandom(hash(seed, 'mood', 'last shore')).weighted(waveAnswerConfig.moods[answer]);
