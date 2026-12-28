import { describe, expect, it } from 'vitest';
import { type DoorPlace, floorLabel, roomNumber } from '../roomNumbers';

const door = (change: Partial<DoorPlace> = {}): DoorPlace => ({
    chunk: { x: 0, z: 0 },
    axis: 'x',
    along: 1,
    isOdd: true,
    level: 0,
    ...change,
});

/** The numbers down one side of a corridor along x, three doors to a chunk, over `chunks` chunks. */
const walked = (chunks: number, manner: Parameters<typeof roomNumber>[1] = 'orderly') =>
    Array.from({ length: chunks * 3 }, (_, index) =>
        roomNumber(door({ chunk: { x: Math.floor(index / 3), z: 0 }, along: 2 + (index % 3) * 5 }), manner, 7),
    );

describe('room numbers', () => {
    it('grow along a corridor from room to room of the world', () => {
        const numbers = walked(8).map((text) => Number.parseInt(text, 10));
        for (const [index, number] of numbers.entries()) if (index) expect(number).toBeGreaterThan(numbers[index - 1]);
    });

    it('put the odd ones down one side and the even ones down the other', () => {
        expect(Number(roomNumber(door({ along: 6 }), 'orderly', 7)) % 2).toBe(1);
        expect(Number(roomNumber(door({ along: 6, isOdd: false }), 'orderly', 7)) % 2).toBe(0);
    });

    it('go up a hundred with every storey, and take a nought underground', () => {
        expect(roomNumber(door({ level: 4.5 }), 'orderly', 7)).toBe('201');
        expect(roomNumber(door({ level: 9 }), 'orderly', 7)).toBe('301');
        expect(floorLabel(-4.5)).toBe('01');
        expect(floorLabel(-9)).toBe('02');
    });

    it('have no thirteenth room where all is in order', () => {
        const thirteenth = door({ chunk: { x: 1, z: 0 }, along: 0.5 });
        expect(roomNumber(thirteenth, 'orderly', 7)).toBe('112A');
        expect(roomNumber(thirteenth, 'skipping', 7)).not.toBe('112A');
    });

    it('go wrong in the ways a dream does', () => {
        expect(new Set(walked(4, 'stuck')).size).toBe(1);
        const falling = walked(4, 'falling').map(Number);
        for (const [index, number] of falling.entries()) if (index) expect(number).toBeLessThan(falling[index - 1]);
        expect(walked(4, 'runaway').some((text) => text.length > 4)).toBe(true);
    });
});
