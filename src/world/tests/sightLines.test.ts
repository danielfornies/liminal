import type { ChunkWalls } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { chunksInSight } from '../sightLines';

/** A chunk with solid walls `top` high, but for its `gaps`; a room under a roof as high where `roofed`. */
const walled = (top: number, roofed: boolean, gaps: Partial<Record<Side, Vec2>> = {}): ChunkWalls => ({
    ...(Object.fromEntries(sides.map((side) => [side, { top, ...(gaps[side] ? { gap: gaps[side] } : {}) }])) as Record<
        Side,
        { top: number; gap?: Vec2 }
    >),
    ...(roofed ? { roof: { height: top, pierced: false } } : {}),
});
const room = (gaps?: Partial<Record<Side, Vec2>>) => walled(3, true, gaps);
const street = (gaps?: Partial<Record<Side, Vec2>>) => walled(12, false, gaps);

const seenFrom = (eye: Vec3, chunks: Record<string, ChunkWalls>) =>
    [...chunksInSight({ eye, wallsOf: (key) => chunks[key] })].sort();

const door: Vec2 = [7, 9];
const all: Vec2 = [0, 16];

describe('chunksInSight', () => {
    test('sees the next room through a door, and not one behind a wall', () => {
        const chunks = { '0,0': room({ e: door }), '1,0': room({ w: door }), '0,1': room() };
        expect(seenFrom([8, 1.7, 8], chunks)).toEqual(['0,0', '1,0']);
    });

    test('looks only as wide past a door as the door lets it', () => {
        const chunks = {
            '0,0': room({ e: door }),
            '1,0': room({ w: door, s: all, e: door }),
            '1,1': room({ n: all }),
            '2,0': room({ w: door }),
        };
        // From far back in the room, the sight runs straight on; close to the door, it reaches round.
        expect(seenFrom([1, 1.7, 8], chunks)).toEqual(['0,0', '1,0', '2,0']);
        expect(seenFrom([14, 1.7, 7.5], chunks)).toEqual(['0,0', '1,0', '1,1', '2,0']);
    });

    test('sees all of the open air, and over a building to what lies behind it', () => {
        const chunks = { '0,0': street(), '1,0': room(), '2,0': street() };
        expect(seenFrom([8, 1.7, 8], chunks)).toEqual(['0,0', '2,0']);
    });

    test('sees into a building off the street through its way in alone', () => {
        const chunks = {
            '0,0': street({ e: door }),
            '1,0': room({ w: door, e: door }),
            '2,0': room({ w: door, s: door }),
            '2,1': room({ n: door }),
        };
        expect(seenFrom([8, 1.7, 8], chunks)).toEqual(['0,0', '1,0', '2,0']);
    });

    test('sees a roof from higher than the wall before it, or where it stands higher', () => {
        const low = { '0,0': walled(4, false), '1,0': room() };
        expect(seenFrom([8, 1.7, 8], low)).toEqual(['0,0']);
        expect(seenFrom([8, 6, 8], low)).toEqual(['0,0', '1,0']);
        expect(seenFrom([8, 1.7, 8], { ...low, '1,0': walled(5, true) })).toEqual(['0,0', '1,0']);
    });

    test('looks up through a skylight at the domes of the rooms around it, and at no flat roof', () => {
        const skylit = (): ChunkWalls => ({ ...room(), roof: { height: 3, pierced: true } });
        expect(seenFrom([8, 1.7, 8], { '0,0': skylit(), '1,0': skylit(), '0,1': room() })).toEqual(['0,0', '1,0']);
    });

    test('looks out of a room into the open air, and not back into the rooms beside it', () => {
        const chunks = {
            '0,0': room({ e: door }),
            '1,0': street({ w: door }),
            '1,1': street(),
            '0,1': room(),
        };
        expect(seenFrom([15.8, 1.7, 8], chunks)).toEqual(['0,0', '1,0', '1,1']);
    });

    test('sees past a chunk that is not built yet to what is built behind it', () => {
        const chunks = { '0,0': street(), '2,0': street(), '3,0': street() };
        expect(seenFrom([8, 1.7, 8], chunks)).toEqual(['0,0', '2,0', '3,0']);
        const rooms = { '0,0': room({ e: door }), '2,0': room({ w: door }), '0,2': room() };
        expect(seenFrom([8, 1.7, 8], rooms)).toEqual(['0,0', '2,0']);
    });
});
