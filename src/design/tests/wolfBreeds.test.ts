import { describe, expect, test } from 'vitest';
import { moods } from '../../types/moods';
import { wolfBreedIn, wolfBreeds } from '../wolfBreeds';

describe('which wolf is met', () => {
    test('is said once for every mood', () => {
        const said = Object.values(wolfBreeds).flatMap(({ moods: own }) => own);
        expect([...said].sort()).toEqual([...moods].sort());
    });

    test('goes by what the place feels like', () => {
        expect(wolfBreedIn(undefined)).toBe('watchful');
        expect(wolfBreedIn('solitary')).toBe('watchful');
        expect(wolfBreedIn('eerie')).toBe('starved');
        expect(wolfBreedIn('menacing')).toBe('old');
    });
});
