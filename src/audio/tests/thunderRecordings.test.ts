import { describe, expect, test } from 'vitest';
import { thunderRecordings } from '../thunderRecordings';

const files = Object.keys(import.meta.glob('../../../public/sounds/thunder/*.m4a')).map((path) =>
    path.split('/').at(-1),
);

describe('the recordings of thunder', () => {
    test('every recording has its file, and every file is a recording', () => {
        const recordings = Object.values(thunderRecordings).flat();
        expect(files.sort()).toEqual(recordings.map((name) => `${name}.m4a`).sort());
    });
});
