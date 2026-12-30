import { nextIn } from '../focusTravel';

const box = (left: number, top: number, width = 100, height = 40) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
});

/** A gallery: two in the header, then prints in rows of three, the last row short. */
const boxes = [
    box(0, 0, 60),
    box(900, 0, 60),
    ...[0, 1, 2, 3, 4].map((i) => box((i % 3) * 320, 100 + Math.floor(i / 3) * 220, 300, 200)),
];
const from = (index: number) => boxes[index];

describe('moving the choice on a card', () => {
    test('goes along a row, and stops at its end', () => {
        expect(nextIn('right', from(2), boxes)).toBe(3);
        expect(nextIn('left', from(4), boxes)).toBe(3);
        expect(nextIn('left', from(2), boxes)).toBeUndefined();
    });

    test('goes straight up and down, from print to print', () => {
        expect(nextIn('down', from(3), boxes)).toBe(6);
        expect(nextIn('up', from(5), boxes)).toBe(2);
        expect(nextIn('down', from(6), boxes)).toBeUndefined();
    });

    test('reaches a header and comes back from it, and a short row from the print above its end', () => {
        expect(nextIn('up', from(2), boxes)).toBe(0);
        expect(nextIn('up', from(4), boxes)).toBe(1);
        expect(nextIn('down', from(1), boxes)).toBe(4);
        expect(nextIn('down', from(4), boxes)).toBe(6);
    });
});
