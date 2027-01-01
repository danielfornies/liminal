import { typedEntries } from '../../shared/objects';
import { type ChunkCoordinates, zoneIds } from '../../types/world';
import { proceduralZone } from '../../world/zoneMap';
import { railTunnelAt } from '../homeRailway';
import { latestJourney, useJourneyEdition } from '../journey';
import { chunkStrangeness } from '../strangeness';
import { bandOdds, countryBetween, kinship, transitionConfig, yieldsTo } from '../transitions';
import { villaBuildingAt } from '../villaBuildings';
import { zones } from '../zones';

describe('kinship', () => {
    test('is symmetric, and every zone is itself', () => {
        for (const a of zoneIds) {
            expect(kinship(a, a)).toBe('same');
            for (const b of zoneIds) expect(kinship(a, b)).toBe(kinship(b, a));
        }
    });

    test('the back-of-house is kin to everything', () => {
        for (const zone of zoneIds) expect(kinship('service', zone)).not.toBe('foreign');
    });

    test('themes of one family are kin, unrelated ones are not', () => {
        expect(kinship('spa', 'sauna')).toBe('kin');
        expect(kinship('hotel', 'palace')).toBe('kin');
        expect(kinship('office', 'hotel')).toBe('foreign');
        expect(kinship('sauna', 'parking')).toBe('foreign');
    });

    test('of two unrelated zones exactly one gives way', () => {
        for (const a of zoneIds)
            for (const b of zoneIds) if (a !== b) expect(yieldsTo(7, a, b)).toBe(!yieldsTo(7, b, a));
    });
});

describe('borders between unrelated places', () => {
    const indoor = (zone: (typeof zoneIds)[number]) => zones[zone].enclosure === 'indoor';

    test('unrelated indoor themes only touch where the world frays', () => {
        for (const seed of [4242, 7]) {
            let touching = 0;
            for (let x = -40; x < 40; x++) {
                for (let z = -40; z < 40; z++) {
                    const a = proceduralZone(seed, { x, z });
                    // A building among the villas, or the tunnel of the railway there, is the way in to whatever lies past it, kin or not.
                    const isWayIn = (chunk: ChunkCoordinates) =>
                        !!villaBuildingAt(seed, chunk) || !!railTunnelAt(seed, chunk);
                    for (const [nx, nz] of [
                        [x + 1, z],
                        [x, z + 1],
                    ]) {
                        const b = proceduralZone(seed, { x: nx, z: nz });
                        if (isWayIn({ x, z }) || isWayIn({ x: nx, z: nz })) continue;
                        if (!indoor(a) || !indoor(b) || kinship(a, b) !== 'foreign') continue;

                        touching++;
                        const strangest = Math.max(
                            chunkStrangeness(seed, { x, z }),
                            chunkStrangeness(seed, { x: nx, z: nz }),
                        );
                        expect(strangest).toBeGreaterThanOrEqual(transitionConfig.surrealFrom);
                    }
                }
            }
            expect(touching).toBeLessThan(200);
        }
    });

    test('the band of service corridors between them is laid somewhere', () => {
        useJourneyEdition(4242, 6);
        let buffers = 0;
        for (let x = -40; x < 40; x++)
            for (let z = -40; z < 40; z++) {
                const distance = Math.hypot(x, z);
                if (distance > 8 && proceduralZone(4242, { x, z }) === 'service') buffers++;
            }
        useJourneyEdition(4242, latestJourney);
        expect(buffers).toBeGreaterThan(20);
    });
});

describe('the bands between unrelated places', () => {
    test('are kin to every place they part', () => {
        expect(bandOdds(['cathedral', 'hell'])).toHaveProperty('catacombs');
        expect(bandOdds(['brutalist', 'hotel'])).toHaveProperty('amberHalls');
        for (const a of zoneIds)
            for (const b of zoneIds)
                for (const [band] of typedEntries(bandOdds([a, b]))) {
                    expect(kinship(band, a)).not.toBe('foreign');
                    expect(kinship(band, b)).not.toBe('foreign');
                }
    });

    test('are of many kinds from the seventh edition on, and always the back-of-house before it', () => {
        const zonesOf = (seed: number) =>
            Array.from({ length: 50 * 50 }, (_, index) =>
                proceduralZone(seed, { x: Math.floor(index / 50) - 25, z: (index % 50) - 25 }),
            );
        const kinds = new Set<string>();
        for (const seed of [4242, 7, 99]) {
            useJourneyEdition(seed, 7);
            const latest = zonesOf(seed);
            useJourneyEdition(seed, 6);
            const before = zonesOf(seed);
            useJourneyEdition(seed, latestJourney);
            latest.forEach((zone, index) => {
                if (zone === before[index]) return;

                expect(before[index]).toBe('service');
                kinds.add(zone);
            });
        }
        expect(kinds.size).toBeGreaterThan(5);
    });
});

describe('places under skies at other hours', () => {
    test('nobody steps out of the night straight into a day, nor off a white terrace into the snow', () => {
        for (const [a, b] of [
            ['street', 'field'],
            ['megablock', 'meadow'],
            ['oldTown', 'downs'],
            ['nightFair', 'japaneseGarden'],
            ['cliffTerraces', 'winter'],
        ] as const) {
            expect(countryBetween(a, b, 'passages')).toBeDefined();
            expect(countryBetween(b, a, 'passages')).toBe(countryBetween(a, b, 'passages'));
        }
        expect(countryBetween('street', 'alley', 'passages')).toBeUndefined();
        expect(countryBetween('field', 'forest', 'passages')).toBeUndefined();
    });

    test('a dream with passages keeps what lay between weathers that never meet', () => {
        expect(countryBetween('desert', 'winter', 'passages')).toBe(countryBetween('desert', 'winter', 'country'));
        expect(countryBetween('street', 'field', 'country')).toBeUndefined();
    });

    test('such places touch only where the world frays', () => {
        const chunks = Array.from({ length: 80 * 80 }, (_, index) => ({
            x: Math.floor(index / 80) - 40,
            z: (index % 80) - 40,
        }));
        const pairs = chunks.flatMap((chunk) => [
            [chunk, { ...chunk, x: chunk.x + 1 }] as const,
            [chunk, { ...chunk, z: chunk.z + 1 }] as const,
        ]);
        for (const seed of [4242, 7, 31])
            for (const pair of pairs) {
                const [a, b] = pair.map((chunk) => proceduralZone(seed, chunk));
                if (!countryBetween(a, b, 'passages')) continue;

                const strangest = Math.max(...pair.map((chunk) => chunkStrangeness(seed, chunk)));
                const where = `${a} and ${b} in ${seed} at ${pair[0].x}, ${pair[0].z}`;
                expect(strangest, where).toBeGreaterThanOrEqual(transitionConfig.surrealFrom);
            }
    });
});
