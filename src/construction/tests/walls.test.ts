import { wallSegments } from '../walls';

describe('wallSegments', () => {
    test('a solid wall is one full-height segment', () => {
        expect(wallSegments([0, 16], [], 3)).toEqual([{ start: 0, end: 16, bottom: 0, isHeader: false }]);
    });

    test('a door leaves a header above it', () => {
        expect(wallSegments([0, 16], [{ start: 6, end: 8, height: 2.2 }], 3)).toEqual([
            { start: 0, end: 6, bottom: 0, isHeader: false },
            { start: 6, end: 8, bottom: 2.2, isHeader: true },
            { start: 8, end: 16, bottom: 0, isHeader: false },
        ]);
    });

    test('an opening as tall as the wall needs no header', () => {
        const segments = wallSegments([0, 16], [{ start: 0, end: 16, height: 3 }], 3);
        expect(segments).toEqual([]);
    });
});
