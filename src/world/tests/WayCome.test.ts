import { describe, expect, test } from 'vitest';
import type { ZoneId } from '../../types/world';
import { WayCome } from '../WayCome';

const walk = (
    rooms: readonly string[],
    { zone = 'hell' as ZoneId, isOpen = (): boolean => true } = {},
    way = new WayCome(isOpen),
) => {
    for (const room of rooms) for (let t = 0; t < 2; t += 0.1) way.update(0.1, room, zone, [Number(room), 0, 0]);
    return way;
};

describe('WayCome', () => {
    test('leads back so many rooms, or as many as there are', () => {
        const way = walk(['1', '2', '3', '4']);
        expect(way.back(2, '4', ['hell'])).toEqual([2, 0, 0]);
        expect(way.back(9, '4', ['hell'])).toEqual([1, 0, 0]);
        expect(way.back(2, '5', ['hell'])).toEqual([3, 0, 0]);
    });

    test('counts a room walked through again as come through last', () => {
        expect(walk(['1', '2', '3', '2', '4']).back(2, '4', ['hell'])).toEqual([3, 0, 0]);
    });

    test('knows of the room they are in where they came through no other', () => {
        expect(walk(['1']).back(3, '1', ['hell'])).toEqual([1, 0, 0]);
    });

    test('knows of nowhere outside the places asked about, nor where nobody could lie', () => {
        expect(walk(['1', '2'], { zone: 'cave' }).back(1, '3', ['hell'])).toBeUndefined();
        expect(walk(['1', '2'], { isOpen: () => false }).back(1, '3', ['hell'])).toBeUndefined();
    });
});
