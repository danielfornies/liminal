import { rectOf, subtractRects } from '../rect';

const areaOf = (rects: { x0: number; z0: number; x1: number; z1: number }[]) =>
    rects.reduce((sum, rect) => sum + (rect.x1 - rect.x0) * (rect.z1 - rect.z0), 0);

describe('subtractRects', () => {
    test('returns the area untouched without holes', () => {
        const area = rectOf(0, 0, 16, 16);
        expect(subtractRects(area, [])).toEqual([area]);
    });

    test('covers exactly the area minus its holes', () => {
        const area = rectOf(0, 0, 16, 16);
        const holes = [rectOf(2, 3, 6, 9), rectOf(10, 10, 14, 15)];
        const covered = subtractRects(area, holes);
        expect(areaOf(covered)).toBeCloseTo(256 - 24 - 20);
    });

    test('clips holes that reach past the area', () => {
        const covered = subtractRects(rectOf(0, 0, 4, 4), [rectOf(-1, -1, 2, 2)]);
        expect(areaOf(covered)).toBeCloseTo(12);
    });
});
