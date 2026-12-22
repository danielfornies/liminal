import { describe, expect, test } from 'vitest';
import { dreamerPoses } from '../../construction/props/dreamer/poses';
import { type StatueMemory, statueAnswers } from '../../types/statue';
import {
    comesNext,
    distanceBehind,
    freshStatue,
    guiding,
    poseBehind,
    rememberAnswer,
    statueConfig,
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
