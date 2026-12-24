import { describe, expect, test } from 'vitest';
import { dreamerPoses } from '../../construction/props/dreamer/poses';
import { type StatueAnswer, type StatueMemory, statueAnswers } from '../../types/statue';
import {
    comesNext,
    distanceBehind,
    freshStatue,
    guiding,
    hasMadePeace,
    homecomings,
    isEstranged,
    isPartingDue,
    mayWarn,
    poseBehind,
    rememberAnswer,
    stateFound,
    statueConfig,
    wearOf,
} from '../dreamerStatue';

const remembering = (memory: Partial<StatueMemory>): StatueMemory => ({ ...freshStatue(), ...memory });

/** Every pose it may be found in behind the dreamer, over the whole range of chance. */
const posesOf = (memory: StatueMemory, seats = true) =>
    new Set(Array.from({ length: 40 }, (_, index) => poseBehind(memory, seats, () => index / 40)));

describe('how the statue is found', () => {
    test('stands like any statue the first time, at the far end of the room', () => {
        expect(posesOf(freshStatue())).toEqual(new Set(['waiting']));
        expect(distanceBehind(freshStatue())).toEqual(statueConfig.distances[0]);
    });

    test('has a pose for every answer, however near it is and with or without a seat', () => {
        for (const last of statueAnswers)
            for (const nearness of [0, 1, 2, 3])
                for (const seats of [true, false])
                    for (const pose of posesOf(remembering({ last, nearness }), seats)) {
                        expect(dreamerPoses).toContain(pose);
                        if (!seats) expect(['sitting', 'grieving']).not.toContain(pose);
                    }
    });

    test('holds a hand up or out to someone who fled, and looms once they have fled again and again', () => {
        for (const pose of posesOf(remembering({ last: 'fled', nearness: 1 })))
            expect(['stopping', 'embracing', 'beckoning', 'offering']).toContain(pose);
        for (const pose of posesOf(remembering({ last: 'fled', nearness: 3 })))
            expect(['looming', 'accusing']).toContain(pose);
    });

    test('covers its face from someone who stared, and sits for someone who sat', () => {
        expect(posesOf(remembering({ last: 'stared' }))).toEqual(new Set(['coveringFace']));
        expect(posesOf(remembering({ last: 'rested' }))).toEqual(new Set(['sitting']));
        expect(posesOf(remembering({ last: 'rested' }), false)).toEqual(new Set(['listening']));
    });

    test('never stands the same way twice running where it has another', () => {
        const memory = remembering({ last: 'fled', nearness: 1, pose: 'stopping' });
        expect(posesOf(memory)).not.toContain('stopping');
        expect(posesOf(memory).size).toBeGreaterThan(0);
    });

    test('keeps slight gestures for when it stands near', () => {
        expect(posesOf(remembering({ last: 'fled', nearness: 0 }))).not.toContain('offering');
        expect(posesOf(remembering({ last: 'fled', nearness: 2 }))).toContain('offering');
    });
});

describe('what the statue remembers', () => {
    test('comes nearer each time they flee, and goes back to the far end once they walk up to it', () => {
        const memory = freshStatue();
        const furthest = [distanceBehind(memory)[1]];
        for (let time = 0; time < 5; time++) {
            rememberAnswer(memory, 'fled', 'stopping');
            furthest.push(distanceBehind(memory)[1]);
        }
        expect(furthest).toEqual([11, 8, 6, 4.5, 4.5, 4.5]);
        rememberAnswer(memory, 'approached', 'looming');
        expect(memory).toMatchObject({ nearness: 0, last: 'approached', pose: 'looming' });
    });

    test('may hold up its palm once in a world, to someone it has met, while the dark may come', () => {
        const known = remembering({ behind: 1 });
        expect(mayWarn(known, true)).toBe(true);
        expect(mayWarn(known, false)).toBe(false);
        expect(mayWarn(freshStatue(), true)).toBe(false);
        expect(mayWarn({ ...known, warned: true }, true)).toBe(false);
        expect(comesNext(remembering({ last: 'heeded' }))).toBe('ahead');
    });

    test('is never within reach of an arm', () => {
        for (const [nearest] of statueConfig.distances) expect(nearest).toBeGreaterThan(3);
    });

    test('comes ahead of someone who walked up to it, and otherwise behind until seen there enough', () => {
        const { behind, ahead } = statueConfig.times;
        expect(guiding).toBe('pointing');
        expect(comesNext(freshStatue())).toBe('behind');
        expect(comesNext(remembering({ last: 'approached', behind }))).toBe('ahead');
        expect(comesNext(remembering({ last: 'approached', ahead }))).toBe('behind');
        expect(comesNext(remembering({ last: 'fled', behind }))).toBeUndefined();
    });
});

/** What it remembers of someone who gave these answers, found once for each. */
const answered = (...answers: StatueAnswer[]) => {
    const memory = { ...freshStatue(), behind: answers.length };
    for (const answer of answers) rememberAnswer(memory, answer, 'waiting');
    return memory;
};

describe('how worn the statue is found', () => {
    /** The thirds it is worn after each of these answers in turn. */
    const thirds = (...answers: StatueAnswer[]) =>
        answers.map((_, index) => Math.round(wearOf(answered(...answers.slice(0, index + 1))) * 3));

    test('is a third more after each flight, and a third less after each kindness', () => {
        expect(wearOf(freshStatue())).toBe(0);
        expect(thirds('fled', 'fled', 'fled', 'fled')).toEqual([1, 2, 3, 3]);
        expect(thirds('fled', 'fled', 'approached', 'rested', 'heeded')).toEqual([1, 2, 1, 0, 0]);
        expect(thirds('fled', 'passed', 'stared', 'fled')).toEqual([1, 1, 1, 2]);
    });

    test('always shows a flight or a kindness that it has room to show, whatever came before', () => {
        const kind = new Set<StatueAnswer>(['approached', 'heeded', 'rescued', 'rested']);
        const hurtful = new Set<StatueAnswer>(['fled', 'left']);
        const walks = (length: number): StatueAnswer[][] =>
            length ? walks(length - 1).flatMap((walk) => statueAnswers.map((answer) => [...walk, answer])) : [[]];
        for (const walk of walks(5)) {
            const worn = [0, ...thirds(...walk)];
            const [before, after] = worn.slice(-2);
            const last = walk[walk.length - 1];
            if (kind.has(last)) expect(after).toBeLessThanOrEqual(Math.max(0, before - 1));
            else if (!hurtful.has(last)) expect(after).toBeLessThanOrEqual(before);
        }
    });

    test('is a third more for one left to the dark, and a third less for one fetched out of it', () => {
        expect(thirds('left', 'fled', 'rescued')).toEqual([1, 2, 1]);
        expect(comesNext(answered('rescued'))).toBe('ahead');
    });

    test('is not at all for a walk begun before the answers were counted', () => {
        expect(wearOf(remembering({ behind: 4, nearness: 3, last: 'fled' }))).toBe(0);
    });
});

describe('how the statue is found', () => {
    test('shows how it was met: run from, stared at and passed by each break it elsewhere', () => {
        expect(stateFound(freshStatue())).toEqual({ wear: 0, split: 0, gone: 0, mended: false });
        expect(stateFound(answered('fled'))).toMatchObject({ wear: 1 / 3, split: 0, gone: 0 });
        expect(stateFound(answered('stared', 'stared', 'stared'))).toMatchObject({ wear: 0, split: 2, gone: 0 });
        expect(stateFound(answered('passed'))).toMatchObject({ gone: 0 });
        expect(stateFound(answered('passed', 'passed', 'passed', 'passed'))).toMatchObject({ wear: 0, gone: 2 });
    });

    test('mends a step of each with a kindness, and is drawn together once nothing is left to mend', () => {
        expect(stateFound(answered('approached'))).toMatchObject({ mended: true });
        expect(stateFound(answered('stared', 'stared', 'rested'))).toMatchObject({ split: 1, mended: false });
        expect(stateFound(answered('fled', 'approached'))).toMatchObject({ wear: 0, mended: false });
        expect(stateFound(answered('fled', 'approached', 'held'))).toMatchObject({ wear: 0, mended: true });
    });

    test('is whole the last time, whatever it had been through', () => {
        const parted = { ...answered('stared', 'stared', 'passed', 'passed', 'passed'), unburdened: true } as const;
        expect(stateFound(parted)).toEqual({ wear: 0 });
    });
});

describe('the last meeting', () => {
    /** Every way to answer it up to `length` times. */
    const walks = (length: number): StatueAnswer[][] =>
        length
            ? [
                  ...walks(length - 1),
                  ...walks(length - 1).flatMap((walk) => statueAnswers.map((answer) => [...walk, answer])),
              ]
            : [[]];

    test('is for someone met twice and kind at the last, or kinder than not', () => {
        expect(hasMadePeace(answered('approached'))).toBe(false);
        expect(hasMadePeace(answered('passed', 'approached'))).toBe(true);
        expect(hasMadePeace(answered('fled', 'fled', 'rested'))).toBe(true);
        expect(hasMadePeace(answered('approached', 'rested', 'fled'))).toBe(true);
        expect(hasMadePeace(answered('approached', 'fled'))).toBe(false);
        expect(hasMadePeace(answered('passed', 'stared', 'passed'))).toBe(false);
        expect(hasMadePeace(freshStatue())).toBe(false);
        // Its raised palm is a meeting too, though it counts in neither number.
        expect(hasMadePeace({ ...answered('heeded'), warned: true })).toBe(true);
    });

    test('is never due to anyone it stays outside from', () => {
        for (const walk of walks(4))
            for (const warned of [undefined, true] as const) {
                const memory = { ...answered(...walk), warned };
                expect(hasMadePeace(memory) && isEstranged(memory)).toBe(false);
            }
    });

    test('is near the exit, and only once: it never comes again after it', () => {
        const friend = answered('passed', 'approached');
        expect(isPartingDue(friend, true)).toBe(true);
        expect(isPartingDue(friend, false)).toBe(false);
        const parted = { ...friend, unburdened: true } as const;
        expect(isPartingDue(parted, true)).toBe(false);
        expect(comesNext(parted)).toBeUndefined();
        expect(mayWarn(parted, true)).toBe(false);
    });

    test('finds it whole, and leaves it whole unless they run from it even then', () => {
        const friend = answered('fled', 'fled', 'fled', 'approached');
        expect(wearOf(friend)).toBeCloseTo(2 / 3);
        const parted: StatueMemory = { ...friend, unburdened: true };
        expect(wearOf(parted)).toBe(0);
        rememberAnswer(parted, 'fled', 'unburdened');
        expect(wearOf(parted)).toBeCloseTo(1 / 3);
        expect(isEstranged(parted)).toBe(true);
    });

    test('leaves the coat at home for someone kind for long, even if they run at the last', () => {
        const parted: StatueMemory = { ...answered('approached', 'approached'), unburdened: true };
        rememberAnswer(parted, 'fled', 'unburdened');
        expect(isEstranged(parted)).toBe(false);
    });
});

describe('how the dream ends with the statue', () => {
    test('is estranged only from someone who ran from it all the way', () => {
        expect(isEstranged(answered('fled', 'fled'))).toBe(true);
        expect(isEstranged(answered('approached', 'fled', 'fled'))).toBe(true);
        expect(isEstranged(answered('fled', 'passed'))).toBe(true);
        expect(isEstranged(answered('fled'))).toBe(false);
        expect(isEstranged(answered('approached', 'fled'))).toBe(false);
        expect(isEstranged(answered('fled', 'fled', 'joined'))).toBe(false);
        expect(isEstranged(answered('passed', 'stared', 'passed'))).toBe(false);
        expect(isEstranged(freshStatue())).toBe(false);
    });

    test('makes peace with someone kind to it at the last', () => {
        for (const kind of ['approached', 'heeded', 'rested'] as const)
            expect(isEstranged(answered('fled', 'fled', 'fled', kind))).toBe(false);
    });

    test('hangs the coat in doubt, as for a walk begun before the answers were counted', () => {
        expect(isEstranged(remembering({ behind: 4, nearness: 3, last: 'fled' }))).toBe(false);
    });

    test('can be tried both ways', () => {
        expect(isEstranged(homecomings.trusted)).toBe(false);
        expect(isEstranged(homecomings.estranged)).toBe(true);
    });
});
