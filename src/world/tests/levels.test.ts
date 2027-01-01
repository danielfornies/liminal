import { landsEndOf } from '../../design/coastBays';
import { groundConfig, isOpenFloor, landHeight, standsInTheOpen } from '../../design/elevation';
import { railTunnelAt } from '../../design/homeRailway';
import { placeOf } from '../../design/journey';
import { worldConfig } from '../../design/worldConfig';
import { type ChunkCoordinates, sides } from '../../types/world';
import { edgeKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const size = worldConfig.chunkSize;

/** The rooms on the band of a dream planned whole, with how far their floors lie over the land, or under it below 0. */
const planned = (seed: number) => {
    const layout = new WorldLayout(seed, emptySave());
    const { exit, journey } = layout;
    const rooms = [...(journey?.places ?? [])].flatMap(([key, { deadEnd, along }]) => {
        if (deadEnd !== undefined) return [];

        const [x, z] = key.split(',').map(Number);
        const chunk: ChunkCoordinates = { x, z };
        const zone = layout.zoneOf(chunk);
        const over = layout.elevation(chunk) - landHeight(seed, [(x + 0.5) * size, (z + 0.5) * size]);
        const nearBeach = [-2, -1, 0, 1, 2].some((dx) =>
            [-2, -1, 0, 1, 2].some((dz) => {
                const near = { x: x + dx, z: z + dz };
                return Math.abs(dx) + Math.abs(dz) <= 2 && layout.isSea(near) && layout.landsEndBy(near) === 'beach';
            }),
        );
        return [{ chunk, zone, over, nearBeach, along }];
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

    test('keep every deep place under the ground, but for a cave through a wall of rock and where one comes out on a beach', () => {
        const deep = rooms.filter(
            ({ chunk, zone, nearBeach }) =>
                zone in groundConfig.under &&
                !nearBeach &&
                !standsInTheOpen(seed, chunk, zone) &&
                // The railway of the streets of home goes into its bank on the level.
                !railTunnelAt(seed, chunk),
        );
        expect(deep.length).toBeGreaterThan(40);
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

describe('a dream with one sea', () => {
    const at = (chunk: ChunkCoordinates) => [(chunk.x + 0.5) * size, (chunk.z + 0.5) * size] as const;

    test.each([2, 5, 11])('of seed %i has it at one level off every bay, and no open land under it', (seed) => {
        const { layout, rooms } = planned(seed);
        const levels = new Set(rooms.map(({ chunk }) => layout.seaLevelNear(chunk)));
        expect(levels.size).toBe(1);
        const [sea = 0] = levels;
        for (const { chunk } of rooms)
            expect(landHeight(seed, [...at(chunk)]), `${chunk.x},${chunk.z}`).toBeGreaterThan(sea + 0.6);
        for (const { chunk, zone } of rooms)
            if (isOpenFloor(zone) && zone !== 'courtyard')
                expect(layout.elevation(chunk), `${zone} at ${chunk.x},${chunk.z}`).toBeGreaterThan(sea);
        expect(Math.abs(landHeight(seed, [size / 2, size / 2]))).toBeLessThan(0.5);
    });

    test('can be walked down to from every bay with a beach', () => {
        for (const seed of [1, 4]) {
            const { layout, rooms } = planned(seed);
            const { bays = [], kinds = [] } = layout.journey?.bays ?? {};
            const waysDown = rooms
                .filter(({ chunk }) =>
                    sides.some((side) => {
                        const shore = neighborOf(chunk, side);
                        return (
                            layout.isSea(shore) &&
                            layout.landsEndBy(shore) === 'beach' &&
                            layout.edge(edgeKey(chunk, side)).kind !== 'wall'
                        );
                    }),
                )
                .map(({ along }) => along);
            for (const [bay, { from, to }] of bays.entries())
                if (landsEndOf[kinds[bay]] === 'beach')
                    expect(
                        waysDown.some((along) => along > from && along < to),
                        `bay ${bay} of seed ${seed}`,
                    ).toBe(true);
        }
    });

    test('leaves the land of an older one as it was', () => {
        const land = () => [100, 700, 1500].map((x) => landHeight(3, [x, -x]));
        new WorldLayout(3, { ...emptySave(), journey: 30 });
        const older = land();
        new WorldLayout(3, emptySave());
        expect(land()).not.toEqual(older);
        new WorldLayout(3, { ...emptySave(), journey: 30 });
        expect(land()).toEqual(older);
    });
});

test('a floor of its own under the open sky is neither the land itself nor a room under a roof', () => {
    for (const zone of ['street', 'japaneseGarden', 'courtyard', 'megablock'] as const)
        expect(isOpenFloor(zone)).toBe(true);
    for (const zone of ['forest', 'skyway', 'office'] as const) expect(isOpenFloor(zone)).toBe(false);
});
