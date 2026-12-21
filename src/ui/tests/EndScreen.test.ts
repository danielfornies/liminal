import { describe, expect, test } from 'vitest';
import { answersOf } from '../EndScreen';

describe('the last card', () => {
    test('says nothing of a dream that left nothing', () => {
        expect(answersOf(undefined)).toEqual([]);
        expect(answersOf({ tones: ['tender'] })).toEqual([]);
    });

    test('answers the walk: what held the eye, the knocking, the blind ways and the pace', () => {
        expect(
            answersOf({
                tones: [],
                kept: { kind: 'thing', id: 'musicBox' },
                knocks: 'opened',
                ways: 'kept',
                pace: 'lingering',
            }),
        ).toEqual([
            'You could not stop looking at the music box.',
            'You opened the doors that knocked.',
            'You kept to the way.',
            'You took your time.',
        ]);
        expect(answersOf({ tones: [], kept: { kind: 'painting', subject: 'house' }, knocks: 'passed' })).toEqual([
            'You could not stop looking at the painting of the house.',
            'You left them knocking.',
        ]);
        expect(answersOf({ tones: [], kept: { kind: 'oddity', id: 'curtain' } })).toEqual([]);
    });
});
