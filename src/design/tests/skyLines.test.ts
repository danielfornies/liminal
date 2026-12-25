import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { parseSteps } from '../dreamSteps';
import { journeyPlan } from '../journey';
import { openSkies } from '../skyLanes';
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

describe.each([4, 7])('the ways over the clouds in world %i, laid in lanes', (seed) => {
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
        const walked = counts.filter((count) => count > 0).length;
        expect(walked).toBeGreaterThan(15);
        expect(counts.filter((count) => count === 1).length / walked).toBeLessThan(0.08);
        expect(counts.filter((count) => count > 3).length).toBe(0);
        expect(counts.filter((count) => count > 2).length / walked).toBeLessThan(0.2);
    });

    test('leave open air between them, and nothing standing in it', () => {
        const [walked, open] = [true, false].map((isWalked) =>
            rooms.filter((chunk) => openSides(chunk).length > 0 === isWalked && !standsOnLand(layout.chunk(chunk))),
        );
        expect(open.length).toBeGreaterThan(walked.length);
        const airs: string[] = Object.values(openSkies);
        for (const chunk of open) expect(airs).toContain(layout.chunk(chunk).archetype);
        for (const chunk of walked) expect(airs).not.toContain(layout.chunk(chunk).archetype);
    });

    test('seldom climb from one to the next', () => {
        const rises = rooms
            .filter((chunk) => !standsOnLand(layout.chunk(chunk)))
            .flatMap((chunk) =>
                openSides(chunk)
                    .map((side) => neighborOf(chunk, side))
                    .filter((beside) => isSkyway(layout.zoneOf(beside)) && !standsOnLand(layout.chunk(beside)))
                    .map((beside) => Math.abs(layout.elevation(beside) - layout.elevation(chunk))),
            );
        expect(rises.filter((rise) => rise > 0.05).length / rises.length).toBeLessThan(0.2);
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
        expect(rises.length).toBeGreaterThan(1);
        for (const rise of rises) {
            expect(rise).toBeGreaterThanOrEqual(27);
            expect(rise).toBeLessThanOrEqual(skyLineConfig.ascent);
        }
    });
});
