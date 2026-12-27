import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { middleOf } from '../coast';
import { parseSteps } from '../dreamSteps';
import { elevationConfig, landHeight } from '../elevation';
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

/** Each has a seed of its own, since one seed holds one plan at a time. */
const comingDown = [
    { dream: 'skyway,forest', seed: 1, isDeep: false },
    { dream: 'fallenSky,office', seed: 6, isDeep: false },
    { dream: 'meadow,skyway,skyway,hell', seed: 3, isDeep: true },
    { dream: 'meadow,fallenSky,cave', seed: 2, isDeep: true },
    { dream: 'meadow,skyway,catacombs', seed: 4, isDeep: true },
];

describe.each(comingDown)('the ways out of the sky in $dream', ({ dream, seed, isDeep }) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(dream).steps });
    void layout.exit;
    const ground = (chunk: ChunkCoordinates) => landHeight(seed, middleOf(chunk));
    const last = dream.split(',').pop();
    const places = [...(layout.journey?.places ?? [])].filter(([, place]) => place.deadEnd === undefined);
    const ways = places
        .map(([key]) => chunkOfKey(key))
        .filter((chunk) => layout.zoneOf(chunk) === last)
        .flatMap((chunk) =>
            sides
                .filter((side) => layout.edge(edgeKey(chunk, side)).kind !== 'wall')
                .map((side) => ({ room: chunk, foot: neighborOf(chunk, side) }))
                .filter(({ foot }) => isSkyway(layout.zoneOf(foot))),
        );

    test('all lead out by a room that stands on the ground, or under it before a deep place', () => {
        expect(ways.length).toBeGreaterThan(0);
        for (const { room, foot } of ways) {
            expect(standsOnLand(layout.chunk(foot))).toBe(true);
            const under = ground(foot) - layout.elevation(foot);
            const { crater } = skyLineConfig;
            const [least, most] = isDeep ? [crater - 5, crater + 5] : [-5, 5];
            expect(under).toBeGreaterThan(least);
            expect(under).toBeLessThan(most);
            expect(Math.abs(layout.elevation(room) - layout.elevation(foot))).toBeLessThan(13.6);
        }
    });

    test('lead a deep place off level with a foot of the sky beside each of its rooms', () => {
        for (const { room } of isDeep ? ways : []) {
            const feet = ways.filter((way) => way.room === room).map(({ foot }) => layout.elevation(foot));
            expect(Math.min(...feet.map((level) => Math.abs(level - layout.elevation(room))))).toBeLessThan(0.05);
        }
    });

    test('have the land lie over a deep place, and over no other', () => {
        for (const { room, foot } of ways) {
            expect(layout.plannedInfo(room).landOver).toBe(isDeep ? 'meadow' : undefined);
            expect(layout.plannedInfo(foot).crater).toBe(isDeep ? skyLineConfig.crater : undefined);
        }
    });

    test('leave no room of a deep place standing over the ground near the sky', () => {
        const sunk = places
            .map(([key]) => chunkOfKey(key))
            .filter((chunk) => layout.zoneOf(chunk) === last && layout.plannedInfo(chunk).landOver === 'meadow');
        expect(sunk.length > 0).toBe(isDeep);
        for (const chunk of sunk) expect(layout.elevation(chunk), `${chunk.x},${chunk.z}`).toBeLessThan(ground(chunk));
    });
});

describe('the storm channels in the sewers under the sky', () => {
    const { steps } = parseSteps('forest,fallenSky,sewer');
    const layout = new WorldLayout(17, { ...emptySave(), steps });
    const channels = [...(layout.journey?.places.keys() ?? [])]
        .map(chunkOfKey)
        .filter((chunk) => layout.zoneOf(chunk) === 'courtyard')
        .map((chunk) => ({ chunk, sewers: sides.map((side) => neighborOf(chunk, side)) }))
        .map(({ chunk, sewers }) => ({ chunk, sewers: sewers.filter((beside) => layout.plannedInfo(beside).landOver) }))
        .filter(({ sewers }) => sewers.length);

    test('lie under the ground, within a climb of a sewer beside them', () => {
        expect(channels.length).toBeGreaterThan(4);
        for (const { chunk, sewers } of channels) {
            const level = layout.elevation(chunk);
            expect(level, `${chunk.x},${chunk.z}`).toBeLessThan(landHeight(17, middleOf(chunk)));
            const off = sewers.map((sewer) => Math.abs(layout.elevation(sewer) - level));
            expect(Math.min(...off), `${chunk.x},${chunk.z}`).toBeLessThanOrEqual(elevationConfig.maximumRise);
        }
    });

    test('leave no foot of the sky without a way on', () => {
        const feet = [...(layout.journey?.places.keys() ?? [])]
            .map(chunkOfKey)
            .filter((chunk) => isSkyway(layout.zoneOf(chunk)) && layout.plannedInfo(chunk).crater);
        expect(feet.length).toBeGreaterThan(0);
        for (const foot of feet) {
            const waysOn = sides.filter(
                (side) =>
                    !isSkyway(layout.zoneOf(neighborOf(foot, side))) &&
                    layout.edge(edgeKey(foot, side)).kind !== 'wall',
            );
            expect(waysOn.length, `${foot.x},${foot.z}`).toBeGreaterThan(0);
        }
    });
});
