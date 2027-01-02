import { parseSteps } from '../../design/dreamSteps';
import {
    bandRoomBeside,
    type JourneyEdition,
    journeyPlan,
    latestJourney,
    placeOf,
    useJourneyEdition,
} from '../../design/journey';
import { waysBetween } from '../../design/precincts';
import { defaultDream, presetDream, presetIds, useDream, worldPreset } from '../../design/presets';
import { chunkStrangeness } from '../../design/strangeness';
import { transitionConfig } from '../../design/transitions';
import { villaBuildingAt } from '../../design/villaBuildings';
import { regionConfig } from '../../design/worldConfig';
import { typedKeys } from '../../shared/objects';
import { type ZoneId, zoneIds } from '../../types/world';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';
import { districtOf, nearestCell, proceduralZone } from '../zoneMap';

describe('proceduralZone', () => {
    test('the origin is always spa, in a dream that starts in the baths, but for one that sets off down the streets of home', () => {
        for (const seed of [1, 2, 3, 99]) {
            useDream(seed, presetDream('stillWater'));
            expect(proceduralZone(seed, { x: 0, z: 0 })).toBe('spa');
            useDream(seed, defaultDream);
            expect(proceduralZone(seed, { x: 0, z: 0 })).toBe('backyards');
        }
    });

    test('in any other dream, its own first places reach the bedroom door', () => {
        for (const preset of presetIds.filter((id) => worldPreset(id).start !== 'baths')) {
            const { start } = worldPreset(preset);
            for (const seed of [1, 2, 3, 99]) {
                useDream(seed, presetDream(preset));
                try {
                    for (let x = -3; x <= 3; x++) {
                        for (let z = -3; z <= 3; z++) {
                            expect(proceduralZone(seed, { x, z }), `${preset} ${seed} ${x},${z}`).not.toBe('spa');
                            expect(districtOf(seed, { x, z }).family, `${preset} ${seed} ${x},${z}`).toBe(start);
                        }
                    }
                } finally {
                    useDream(seed, defaultDream);
                }
            }
        }
    });

    test('the same seed and chunk always give the same zone', () => {
        expect(proceduralZone(7, { x: 14, z: -9 })).toBe(proceduralZone(7, { x: 14, z: -9 }));
    });

    test('far away, many different zones appear', () => {
        // Over the ground the journey covers: it heads north, out of the bedroom door, for well over a hundred chunks.
        const seen = new Set<string>();
        for (let x = -80; x <= 80; x += 4) {
            for (let z = -170; z <= 40; z += 4) seen.add(proceduralZone(12345, { x, z }));
        }
        expect(seen.size).toBeGreaterThanOrEqual(10);
        for (const zone of seen) expect(zoneIds).toContain(zone);
    });
});

describe('country whose weather never meets', () => {
    /** Every zone beside another in dreams of `steps`, by the rules of `edition`. */
    const metIn = (steps: string, edition: JourneyEdition): Set<string> => {
        const met = new Set<string>();
        for (const seed of [1, 2, 3, 4, 5, 6]) {
            useDream(seed, { kind: 'custom', ...parseSteps(steps) });
            useJourneyEdition(seed, edition);
            try {
                for (let x = -30; x <= 30; x++)
                    for (let z = -40; z <= 10; z++) {
                        if (chunkStrangeness(seed, { x, z }) >= transitionConfig.surrealFrom) continue;

                        const own = proceduralZone(seed, { x, z });
                        for (const beside of [
                            { x: x + 1, z },
                            { x, z: z + 1 },
                        ]) {
                            if (chunkStrangeness(seed, beside) >= transitionConfig.surrealFrom) continue;

                            met.add([own, proceduralZone(seed, beside)].sort().join('|'));
                        }
                    }
            } finally {
                useDream(seed, defaultDream);
                useJourneyEdition(seed, latestJourney);
            }
        }
        return met;
    };

    test.each([
        ['desert,winter', 'canyon'],
        ['japaneseGarden,winter', 'forest'],
    ])('has a room of other country between it: %s', (steps, between) => {
        const pair = steps.split(',').sort().join('|');
        const met = metIn(steps, latestJourney);
        expect(met).not.toContain(pair);
        for (const zone of steps.split(',')) expect(met).toContain([zone, between].sort().join('|'));
    });

    test('meets all the same in dreams begun before', () => {
        expect(metIn('desert,winter', 32)).toContain('desert|winter');
    });
});

/** Whether two chunks are of one place to whoever walks them: of one theme, or a building and what it stands in. */
const belongs = (a: ZoneId, b: ZoneId): boolean => a === b || waysBetween(a, b, latestJourney) !== undefined;

describe('theme areas', () => {
    test('a theme lasts: on average a zone runs for more than six chunks in a line', () => {
        let edges = 0;
        let changes = 0;
        for (const seed of [4242, 1, 2, 3, 4, 5]) {
            const zone = (x: number, z: number) => proceduralZone(seed, { x, z });
            for (let x = -40; x < 40; x++) {
                for (let z = -40; z < 40; z++) {
                    edges += 2;
                    if (!belongs(zone(x, z), zone(x + 1, z))) changes++;
                    if (!belongs(zone(x, z), zone(x, z + 1))) changes++;
                }
            }
        }
        expect(changes / edges).toBeLessThan(1 / 6);
    });

    test('a district is hardly ever a lone chunk of its theme', () => {
        const seeds = [4242, 1, 2, 3, 4, 5];
        let lonely = 0;
        for (const seed of seeds) {
            const zone = (x: number, z: number) => proceduralZone(seed, { x, z });
            for (let x = -30; x < 30; x++) {
                for (let z = -30; z < 30; z++) {
                    // A building among the villas stands by itself on purpose.
                    if (villaBuildingAt(seed, { x, z })) continue;
                    // So does a room of back-of-house where three places meet, which is no district's theme.
                    if (transitionConfig.connective.includes(zone(x, z))) continue;

                    const around = [zone(x + 1, z), zone(x - 1, z), zone(x, z + 1), zone(x, z - 1)];
                    if (!around.some((other) => belongs(zone(x, z), other))) lonely++;
                }
            }
        }
        // Under one in six hundred.
        expect(lonely / (seeds.length * 60 * 60)).toBeLessThan(1 / 600);
    });

    test('every family is reachable and names real zones', () => {
        for (const id of typedKeys(regionConfig.families)) {
            const family = regionConfig.families[id];
            for (const zone of [...Object.keys(family.zones), ...Object.keys(family.pockets)])
                expect(zoneIds).toContain(zone as ZoneId);
        }
    });
});

describe('the sky off the band', () => {
    test('is as fair or as dark as the room of the band beside it', () => {
        const seed = 8;
        new WorldLayout(seed, { ...emptySave(), steps: parseSteps('skyway').steps });
        const plan = journeyPlan(seed);
        const found = { fair: 0, dark: 0 };
        for (let x = -30; x <= 30; x++) {
            for (let z = -30; z <= 30; z++) {
                const room = bandRoomBeside(seed, { x, z });
                if (placeOf(plan, { x, z }) || !room) continue;

                const zone = proceduralZone(seed, { x, z });
                expect(zone, `${x},${z}`).toBe(proceduralZone(seed, room));
                found[zone === 'fallenSky' ? 'dark' : 'fair']++;
            }
        }
        expect(found.fair).toBeGreaterThan(100);
    });
});

describe('nearestCell', () => {
    test('neighbouring points mostly share a cell', () => {
        const a = nearestCell(10.2, 10.2, 5, 3);
        const b = nearestCell(10.3, 10.25, 5, 3);
        expect(a).toEqual(b);
    });
});
