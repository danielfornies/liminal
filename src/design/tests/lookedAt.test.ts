import { describe, expect, test } from 'vitest';
import type { Motif } from '../../types/dreamer';
import { freshStatue } from '../dreamerStatue';
import { likenessOf, lookedAtConfig, mayLook, rememberStared } from '../lookedAt';

const horse: Motif = { kind: 'animal', species: 'horse' };
const house: Motif = { kind: 'painting', subject: 'house' };
const shore: Motif = { kind: 'painting', subject: 'shore' };
const sky: Motif = { kind: 'oddity', id: 'impossibleSky' };

describe('what the statue goes to look at', () => {
    test('is the very thing they stared at, the latest first, and any painting after those', () => {
        const stared = [horse, house];
        expect(likenessOf(stared, house)).toBe(0);
        expect(likenessOf(stared, horse)).toBe(1);
        expect(likenessOf(stared, shore)).toBe(2);
        expect(likenessOf([horse], shore)).toBeUndefined();
        expect(likenessOf([sky], sky)).toBeUndefined();
    });

    test('is kept in mind once stared at long enough, and only so many', () => {
        const memory = freshStatue();
        rememberStared(memory, horse, lookedAtConfig.held - 0.1);
        expect(memory.looked).toBeUndefined();
        rememberStared(memory, horse, lookedAtConfig.held);
        rememberStared(memory, horse, 40);
        expect(memory.looked?.at).toEqual([horse]);
        for (let index = 0; index < 20; index++)
            rememberStared(memory, { kind: 'furnishing', id: `${index}` as 'rockingHorse' }, 9);
        expect(memory.looked?.at).toHaveLength(lookedAtConfig.kept);
    });

    test('is looked for once, by someone who has met it', () => {
        expect(mayLook(freshStatue())).toBe(false);
        expect(mayLook({ ...freshStatue(), ahead: 1 })).toBe(true);
        expect(mayLook({ ...freshStatue(), behind: 1, looked: { at: [], found: true } })).toBe(false);
    });

    test('is never a small thing left behind, which would not be made out', () => {
        const letter: Motif = { kind: 'thing', id: 'letter' };
        const memory = freshStatue();
        rememberStared(memory, letter, 60);
        expect(memory.looked).toBeUndefined();
        expect(likenessOf([letter], letter)).toBeUndefined();
    });
});
