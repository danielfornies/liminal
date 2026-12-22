import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { parseSteps } from '../dreamSteps';
import { journeyPlan } from '../journey';
import { isSkyway, skyLineConfig, skyWaysFrom, standsOnLand } from '../skyLines';

describe('the sides a room over the clouds opens on', () => {
    test('are the way on and the way back', () => {
        const choices = sides.map((side) => ({ side, rise: 0 }));
        expect(skyWaysFrom(choices, [1, 0])).toEqual(['e', 'w']);
    });

    test('take in a side way where there is no way on', () => {
        const choices = (['n', 'w'] as const).map((side) => ({ side, rise: 0 }));
        expect([...skyWaysFrom(choices, [1, 0])].sort()).toEqual(['n', 'w']);
    });
});

describe.each([4, 7])('the ways over the clouds in world %i', (seed) => {
    const { steps } = parseSteps('meadow,skyway,forest');
    const layout = new WorldLayout(seed, { ...emptySave(), steps });
    const openSides = (chunk: ChunkCoordinates) =>
        sides.filter((side) => layout.edge(edgeKey(chunk, side)).kind !== 'wall');
    const rooms = [...journeyPlan(seed).places.entries()]
        .filter(([, place]) => place.deadEnd === undefined)
        .map(([key]) => chunkOfKey(key))
        .filter((chunk) => isSkyway(layout.zoneOf(chunk)));

    test('seldom come to a dead end or a crossroads', () => {
        const counts = rooms.map((chunk) => openSides(chunk).length);
        expect(rooms.length).toBeGreaterThan(50);
        expect(counts.filter((count) => count < 2).length / rooms.length).toBeLessThan(0.02);
        expect(counts.filter((count) => count > 3).length / rooms.length).toBeLessThan(0.05);
        // Lines join where the band's edge cuts them off, the oftener the shorter the stretch.
        expect(counts.filter((count) => count > 2).length / rooms.length).toBeLessThan(0.42);
    });

    test('are climbed to from the land in one great climb', () => {
        const rises = rooms
            .filter((chunk) => standsOnLand(layout.chunk(chunk)))
            .flatMap((foot) =>
                openSides(foot)
                    .map((side) => neighborOf(foot, side))
                    .filter((beyond) => !standsOnLand(layout.chunk(beyond)))
                    .map((beyond) => layout.elevation(beyond) - layout.elevation(foot)),
            );
        expect(rises.length).toBeGreaterThan(3);
        for (const rise of rises) {
            expect(rise).toBeGreaterThanOrEqual(27);
            expect(rise).toBeLessThanOrEqual(skyLineConfig.ascent);
        }
    });
});
