import { Strokes } from '../Strokes';

test('strokes are counted, and the nearest since the last frame is told once', () => {
    const strokes = new Strokes();
    for (const metres of [45, 12, 30]) strokes.note(metres);
    expect(strokes.count).toBe(3);
    expect(strokes.takeNearest()).toBe(12);
    expect(strokes.takeNearest()).toBe(Number.POSITIVE_INFINITY);
});
