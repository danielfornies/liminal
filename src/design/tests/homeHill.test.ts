import { swellAt } from '../../shared/swell';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { isAvenueRoom, isRailRoom } from '../hillEstate';
import { homeFloorOf, homeHillAt, homeHillConfig, isHomeRoom } from '../homeHill';
import { homeStreetsAt, journeyPlan, latestJourney, useJourneyEdition } from '../journey';
import { bedroomConfig, worldConfig } from '../worldConfig';

const seeds = [3, 7, 11, 41];
const { chunkSize } = worldConfig;

const streetsOf = (seed: number) =>
    [...journeyPlan(seed).places.keys()].map(chunkOfKey).filter((chunk) => homeStreetsAt(seed, chunk) === 'leaving');

describe('the hill of home', () => {
    afterEach(() => {
        for (const seed of seeds) useJourneyEdition(seed, latestJourney);
    });

    test.each(seeds)('has the avenue and the railway on the level at its foot, in world %i', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const flat = streetsOf(seed).filter((chunk) => {
            const { archetype } = layout.chunk(chunk);
            return isAvenueRoom(archetype) || isRailRoom(archetype);
        });
        expect(flat.length).toBeGreaterThan(10);
        for (const chunk of flat) expect(layout.plannedInfo(chunk).swell).toBeUndefined();
    });

    test.each(seeds)('has the house near the top, its floor level with the street before it, in world %i', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const { house, frontDoor } = bedroomConfig;
        expect(layout.plannedInfo(house).elevation).toBe(homeHillConfig.high);
        const [from, to] = frontDoor.span;
        for (const along of [from, to])
            expect(homeHillAt(seed, [0, house.z * chunkSize + along])).toBeCloseTo(homeHillConfig.high, 2);
        for (const edge of Object.values(layout.plannedInfo(house).edges)) expect(edge.rise).toBe(0);
    });

    test.each(seeds)('comes down to whatever lies past it, and is nowhere too steep to walk, in world %i', (seed) => {
        // The gardens beside the walk, which nobody gets into, lie on the hill as well.
        const isOf = (chunk: ChunkCoordinates) => isHomeRoom(chunk) || homeStreetsAt(seed, chunk) === 'leaving';
        for (const chunk of streetsOf(seed)) {
            const [x, z] = [chunk.x * chunkSize, chunk.z * chunkSize];
            for (const along of [0, 4, 8, 12, 16]) {
                if (!isOf(neighborOf(chunk, 'n'))) expect(homeHillAt(seed, [x + along, z])).toBeLessThan(1e-3);
                if (!isOf(neighborOf(chunk, 'w'))) expect(homeHillAt(seed, [x, z + along])).toBeLessThan(1e-3);
                const point: [number, number] = [x + along, z + 8];
                const here = homeHillAt(seed, point);
                const steep = Math.hypot(
                    homeHillAt(seed, [point[0] + 1, point[1]]) - here,
                    homeHillAt(seed, [point[0], point[1] + 1]) - here,
                );
                expect(steep).toBeLessThan(0.3);
            }
        }
    });

    test.each(seeds)('comes again on the way back, up to the front door the dream ends at, in world %i', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const { exit } = layout;
        const { exitFrom } = layout.save;
        if (!exit || !exitFrom) throw new Error('no front door at the end');
        const { high, nearTop } = homeHillConfig;
        const stands = layout.plannedInfo(exit).elevation - layout.elevation(exit);
        expect(stands).toBeGreaterThan(high - nearTop - 1);
        expect(stands).toBeLessThanOrEqual(high);

        const back = [...journeyPlan(seed).places.keys()]
            .map(chunkOfKey)
            .filter((chunk) => homeStreetsAt(seed, chunk) === 'returning');
        for (const chunk of back) {
            const { archetype } = layout.chunk(chunk);
            if (isAvenueRoom(archetype) || isRailRoom(archetype))
                expect(layout.plannedInfo(chunk).swell, chunkKey(chunk)).toBeUndefined();
        }
    });

    test.each(seeds)('has the floors either side of every way meet, wherever it leads, in world %i', (seed) => {
        const layout = new WorldLayout(seed, emptySave());
        const { exit } = layout;
        const streets = [...journeyPlan(seed).places.keys()]
            .map(chunkOfKey)
            .filter((chunk) => homeStreetsAt(seed, chunk) !== undefined);
        for (const chunk of [...streets, bedroomConfig.house, ...(exit ? [exit] : [])]) {
            const own = layout.plannedInfo(chunk);
            for (const side of sides) {
                const { shape, rise } = own.edges[side];
                if (shape.kind === 'wall') continue;

                const beyond = layout.plannedInfo(neighborOf(chunk, side));
                const middle = shape.kind === 'open' ? chunkSize / 2 : (shape.start + shape.end) / 2;
                const at = (inset: number): [number, number] =>
                    side === 'n' || side === 's' ? [middle, inset] : [inset, middle];
                const isNear = side === 'n' || side === 'w';
                const here = own.elevation + swellAt(own.swell, at(isNear ? 0 : chunkSize));
                const there = beyond.elevation + swellAt(beyond.swell, at(isNear ? chunkSize : 0));
                expect(Math.abs(there - here - rise), `${chunkKey(chunk)} ${side}`).toBeLessThan(0.06);
            }
        }
    });

    test('is not on the way back in a dream begun before it was', () => {
        useJourneyEdition(7, 52);
        const layout = new WorldLayout(7, { ...emptySave(), journey: 52 });
        const { exit } = layout;
        if (!exit) throw new Error('no exit');
        expect(homeFloorOf(7)).toBe(homeHillConfig.high);
        expect(layout.plannedInfo(exit).elevation).toBe(layout.elevation(exit));
    });

    test('is in no dream begun before it', () => {
        useJourneyEdition(7, 49);
        expect(homeFloorOf(7)).toBe(0);
    });
});
