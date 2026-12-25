import { describe, expect, test } from 'vitest';
import { doorRecordings } from '../doorRecordings';

const setFiles = Object.keys(import.meta.glob('../../../public/sounds/doors/*.m4a')).map((path) =>
    path.split('/').at(-1),
);

describe('the recorded sounds of doors', () => {
    test('every set has its file, and every file is a set', () => {
        const sets = Object.keys(doorRecordings).map((id) => `${id}.m4a`);
        expect(setFiles.sort()).toEqual(sets.sort());
    });
});
