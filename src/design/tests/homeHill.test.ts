import type { ChunkCoordinates } from '../../types/world';
import { chunkOfKey, neighborOf } from '../../world/chunkKeys';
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

    test('is in no dream begun before it', () => {
        useJourneyEdition(7, 49);
        expect(homeFloorOf(7)).toBe(0);
    });
});
