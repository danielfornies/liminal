import { parseSteps } from '../../design/dreamSteps';
import { floodableRooms, floodConfig } from '../../design/floods';
import { metroLineConfig } from '../../design/metroLines';
import type { ChunkRecord } from '../../types/world';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

/** The rooms of a world dreamt of `dream`, over the square where its second and third stretches lie. */
const roomsOf = (seed: number, dream: string): ChunkRecord[] => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(dream).steps });
    const reach = Array.from({ length: 41 }, (_, index) => index - 20);
    return reach.flatMap((x) => reach.map((z) => layout.chunk({ x: x * 2, z: z * 2 })));
};

describe.each([
    ['metro', 'street,metro,metro'],
    ['sewer', 'megablock,sewer,sewer'],
    ['cave', 'cave,cave,cave'],
] as const)('the dark water in the %s', (zone, dream) => {
    const rooms = [1, 2, 7].flatMap((seed) => roomsOf(seed, dream)).filter((room) => room.zone === zone);
    const flooded = rooms.filter(({ flood }) => flood !== undefined);

    test('has come up in a few places, and never in most', () => {
        expect(flooded.length).toBeGreaterThan(0);
        expect(flooded.length / rooms.length).toBeLessThan(0.25);
    });

    test('stands only in rooms made to take it, no deeper than can be waded', () => {
        const [least, most] = floodConfig.depth;
        for (const { archetype, flood = 0, finish, deadEnd } of flooded) {
            expect(floodableRooms).toContain(archetype);
            expect(flood).toBeGreaterThanOrEqual(least);
            expect(flood).toBeLessThanOrEqual(most);
            expect(deadEnd).toBeUndefined();
            if (zone === 'metro') expect(finish).toBe(metroLineConfig.finishes.dark);
        }
    });
});

test('a flooded room is as deep when a world is opened again, and no deeper than can be waded', () => {
    const [, most] = floodConfig.depth;
    const room: ChunkRecord = { zone: 'cave', archetype: 'cavern', variant: 0, elevation: 0, mood: 'serene' };
    const chunks = { '1,1': { ...room, flood: 0.7 }, '2,1': { ...room, flood: most + 1 } };
    const read = parseSave(JSON.parse(JSON.stringify({ ...emptySave(), chunks }))).chunks;
    expect(read['1,1'].flood).toBe(0.7);
    expect(read['2,1'].flood).toBeUndefined();
});
