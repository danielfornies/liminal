import { describe, expect, test } from 'vitest';
import { SeededRandom } from '../../shared/random';
import {
    fadeReactions,
    holdsBack,
    type LearntReactions,
    learn,
    learntOdds,
    type Variation,
    variationOf,
    warinessAfter,
    workingOf,
} from '../reactions';
import { uneaseConfig } from '../unease';

const { odds, fadeSeconds, wariness, variation } = uneaseConfig.reactions;

describe('learntOdds', () => {
    test('brings what moves the dreamer more and what they ignore less, within bounds', () => {
        expect(learntOdds()).toBe(1);
        expect(learntOdds({ froze: 1 })).toBeGreaterThan(1);
        expect(learntOdds({ ignored: 1 })).toBeLessThan(1);
        expect(learntOdds({ turned: 1000 })).toBeLessThanOrEqual(odds[1]);
        expect(learntOdds({ ignored: 1000 })).toBeGreaterThanOrEqual(odds[0]);
    });

    test('follows the dreamer as they are now: older reactions fade, and are forgotten', () => {
        const learnt: LearntReactions = {};
        for (let times = 0; times < 3; times++) learn(learnt, 'knock', 'turned');
        fadeReactions(learnt, fadeSeconds * 2);
        learn(learnt, 'knock', 'ignored');
        expect(workingOf(learnt.knock)).toBeLessThan(0);
        fadeReactions(learnt, fadeSeconds * 10);
        expect(learnt).toEqual({});
    });
});

describe('variationOf', () => {
    test('leaves a kind that does not work as it is', () => {
        expect(variationOf({ ignored: 2 })).toMatchObject({ far: 0.5, slow: 1, extra: 0 });
    });

    test('changes everything about one that works, each time it returns', () => {
        const random = new SeededRandom(3);
        let previous: Variation | undefined;
        for (let times = 0; times < 20; times++) {
            const next = variationOf({ turned: 2 }, previous, () => random.next());
            expect(variation.extras).toContain(next.extra);
            if (previous) {
                expect(next.side).toBe(-previous.side);
                expect(next.far > 0.5).toBe(previous.far < 0.5);
                expect(next.slow > 1).toBe(previous.slow < 1);
                expect(next.extra).not.toBe(previous.extra);
            }
            previous = next;
        }
    });
});

describe('holdsBack', () => {
    test('waits for a dreamer who keeps looking back, not one who did once, and never for ever', () => {
        const once = warinessAfter(0, 1, ['turned']);
        const twice = warinessAfter(once, 10, ['turned']);
        expect(holdsBack(once, 0)).toBe(false);
        expect(holdsBack(twice, 0)).toBe(true);
        expect(holdsBack(warinessAfter(twice, wariness.fadeSeconds, []), 0)).toBe(false);
        expect(holdsBack(wariness.most, wariness.longestHold)).toBe(false);
    });
});
