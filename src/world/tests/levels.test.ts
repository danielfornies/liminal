import { groundConfig, isOpenFloor, landHeight, standsInTheOpen } from '../../design/elevation';
import { placeOf } from '../../design/journey';
import { worldConfig } from '../../design/worldConfig';
import type { ChunkCoordinates } from '../../types/world';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const size = worldConfig.chunkSize;

/** The rooms on the band of a dream planned whole, with how far their floors lie over the land, or under it below 0. */
const planned = (seed: number) => {
    const layout = new WorldLayout(seed, emptySave());
    const { exit, journey } = layout;
    const rooms = [...(journey?.places ?? [])].flatMap(([key, { deadEnd }]) => {
        if (deadEnd !== undefined) return [];

        const [x, z] = key.split(',').map(Number);
        const chunk: ChunkCoordinates = { x, z };
        const zone = layout.zoneOf(chunk);
        const over = layout.elevation(chunk) - landHeight(seed, [(x + 0.5) * size, (z + 0.5) * size]);
        return [{ chunk, zone, over }];
    });
    return { seed, layout, exit, rooms };
};

describe.each([2, 5])('the levels of a dream of seed %i', (seed) => {
    const { layout, exit, rooms } = planned(seed);

    test('leave its exit within reach', () => {
        const from = layout.save.exitFrom;
        const along = from && layout.journey && placeOf(layout.journey, from)?.along;
        expect(exit).toBeDefined();
        expect(along).toBeGreaterThan((layout.journey?.length ?? 0) / 2);
    });

    test('keep whatever is open to the sky by the ground, however deep or high the walk had come before it', () => {
        const open = rooms.filter(({ zone }) => isOpenFloor(zone) && zone !== 'courtyard');
        expect(open.length).toBeGreaterThan(50);
        for (const { over, zone, chunk } of open)
            expect(Math.abs(over), `${zone} at ${chunk.x},${chunk.z}`).toBeLessThan(26);
        expect(open.filter(({ over }) => Math.abs(over) < 10).length / open.length).toBeGreaterThan(0.7);
    });

    test('keep every deep place under the ground, but for a cave through a wall of rock', () => {
        const deep = rooms.filter(
            ({ chunk, zone }) => zone in groundConfig.under && !standsInTheOpen(seed, chunk, zone),
        );
        expect(deep.length).toBeGreaterThan(50);
        const shallow = deep.filter(({ over }) => over > -4.5);
        expect(shallow.length / deep.length).toBeLessThan(0.03);
    });

    test('keep a court out of the ground, unless it is a drain of the sewers', () => {
        const courts = rooms.filter(({ chunk, zone }) => {
            if (zone !== 'courtyard') return false;

            const { x, z } = chunk;
            const near = [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1, 2].map((dz) => ({ x: x + dx, z: z + dz })));
            return !near.some((beside) => layout.zoneOf(beside) in groundConfig.under);
        });
        expect(courts.length).toBeGreaterThan(20);
        for (const { over, chunk } of courts) expect(over, `${chunk.x},${chunk.z}`).toBeGreaterThan(-9);
    });
});

test('a floor of its own under the open sky is neither the land itself nor a room under a roof', () => {
    for (const zone of ['street', 'japaneseGarden', 'courtyard', 'megablock'] as const)
        expect(isOpenFloor(zone)).toBe(true);
    for (const zone of ['forest', 'skyway', 'office'] as const) expect(isOpenFloor(zone)).toBe(false);
});
