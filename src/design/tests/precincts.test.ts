import { describe, expect, test } from 'vitest';
import { typedEntries, typedKeys } from '../../shared/objects';
import { type ChunkCoordinates, sides, type ZoneId } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { type ArchetypeId, archetypes } from '../archetypes';
import { plazaAt } from '../blockPlan';
import { lotAt } from '../cityGrid';
import { parseSteps } from '../dreamSteps';
import { frontOn } from '../fronts';
import { latestJourney } from '../journey';
import { liesOpen } from '../openYards';
import {
    blockAt,
    heldIn,
    openShare,
    type Precincts,
    precincts,
    precinctsHolding,
    precinctsOf,
    waysBetween,
} from '../precincts';
import { streetPlaceAt } from '../streetGrid';

const seeds = [3, 7, 11];
const around = Array.from(
    { length: 40 * 40 },
    (_, index): ChunkCoordinates => ({
        x: (index % 40) - 20,
        z: Math.floor(index / 40) - 20,
    }),
);
const { factories, fairs } = precincts;

describe('places that stand within another', () => {
    test('are of two rooms or four, with the place round them left between any two', () => {
        for (const seed of seeds)
            for (const kind of [factories, fairs]) {
                const rooms = new Map<string, number>();
                for (const chunk of around) {
                    const block = blockAt(seed, chunk, kind);
                    if (!block) continue;

                    const name = `${block.x},${block.z}`;
                    rooms.set(name, (rooms.get(name) ?? 0) + 1);
                    // What stands next to a room of a block is of that block, or open.
                    for (const [dx, dz] of [
                        [1, 0],
                        [0, 1],
                    ]) {
                        const next = blockAt(seed, { x: chunk.x + dx, z: chunk.z + dz }, kind);
                        expect(next ?? block).toEqual(block);
                    }
                }
                for (const count of rooms.values()) expect(count).toBeLessThanOrEqual(4);
                expect(rooms.size).toBeGreaterThan(50);
            }
    });

    test('are factories in the yards and yards in the works, from the twelfth edition on', () => {
        expect(precinctsOf('gasworks', 11)).toBeUndefined();
        expect(precinctsOf('gasworks', 12)).toBe(factories);
        expect(precinctsHolding('works', 11)).toEqual([]);
        expect(precinctsHolding('works', 12)).toEqual([factories]);
        expect(precinctsOf('nightFair', 11)).toBe(fairs);
        const block = { x: 0, z: 0 };
        expect(heldIn(7, block, 'gasworks', factories)).toBe('works');
        expect(heldIn(7, block, 'works', factories)).toBe('gasworks');
        expect(heldIn(7, block, 'forest', factories)).toBeUndefined();
    });

    test('are yards all through the works, and close by the bedroom, from the twenty-fifth edition on', () => {
        expect(precinctsOf('works', 24)).toBe(factories);
        expect(precinctsOf('works', 25)).toBe(precincts.worksYards);
        expect(precinctsOf('gasworks', 24)).toBe(factories);
        expect(precinctsOf('gasworks', 25)).toBe(precincts.yardFactories);
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps('works').steps });
            const near = around.filter(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) <= 7);
            const zones = near.map((chunk) => layout.zoneOf(chunk));
            const yards = zones.filter((zone) => zone === 'gasworks').length;
            const halls = zones.filter((zone) => zone === 'works').length;
            expect(yards / (yards + halls)).toBeGreaterThan(0.3);
            expect(yards / (yards + halls)).toBeLessThan(0.75);
        }
    });

    test('are left out of some yards of the works from the twenty-sixth edition on, and those take their whole precinct', () => {
        const { wideYards, wideYardFactories, worksYards, yardFactories } = precincts;
        expect(precinctsOf('works', 25)).toBe(worksYards);
        expect(precinctsOf('gasworks', 25)).toBe(yardFactories);
        expect(precinctsOf('works', 26)).toBe(wideYards);
        expect(precinctsOf('gasworks', 26)).toBe(wideYardFactories);
        for (const seed of seeds) {
            const open = around.filter((chunk) => liesOpen(seed, chunk));
            expect(open.length / around.length).toBeGreaterThan(openShare - 0.15);
            expect(open.length / around.length).toBeLessThan(openShare + 0.15);
            for (const chunk of open) {
                expect(blockAt(seed, chunk, wideYards)).toBeDefined();
                expect(blockAt(seed, chunk, wideYardFactories)).toBeUndefined();
            }
            // The others are laid as they were.
            for (const chunk of around.filter((chunk) => !liesOpen(seed, chunk))) {
                expect(blockAt(seed, chunk, wideYards)).toEqual(blockAt(seed, chunk, worksYards));
                expect(blockAt(seed, chunk, wideYardFactories)).toEqual(blockAt(seed, chunk, yardFactories));
            }
        }
    });

    test('are walked into and out of again on the way through industry', () => {
        expect(latestJourney).toBeGreaterThanOrEqual(12);
        const layout = new WorldLayout(3, emptySave());
        const industry = Array.from({ length: 12 * 20 }, (_, index) => ({
            x: -38 + (index % 12),
            z: -142 + Math.floor(index / 12),
        }));
        const crossings = industry.flatMap((chunk) => {
            const zone = layout.zoneOf(chunk);
            const east = { x: chunk.x + 1, z: chunk.z };
            const pair = [zone, layout.zoneOf(east)].sort().join();
            return pair === 'gasworks,works' ? [layout.edgesOf(chunk).e.shape.kind] : [];
        });
        expect(crossings.length).toBeGreaterThan(10);
        const open = crossings.filter((kind) => kind !== 'wall').length;
        expect(open / crossings.length).toBeGreaterThan(0.5);
    });

    test('are buildings with a street on every side of them, from the sixteenth edition on', () => {
        expect(precinctsOf('street', 15)).toBeUndefined();
        expect(precinctsOf('street', 16)).toBe(precincts.city);
        for (const seed of seeds) {
            const buildings = new Set<string>();
            for (const chunk of around) {
                const building = blockAt(seed, chunk, precincts.city);
                if (!building) continue;

                buildings.add(`${building.x},${building.z}`);
                expect(streetPlaceAt(seed, chunk)).toBe('way');
                const beside = [
                    { x: chunk.x + 1, z: chunk.z },
                    { x: chunk.x, z: chunk.z + 1 },
                ];
                for (const next of beside) expect(blockAt(seed, next, precincts.city) ?? building).toEqual(building);
            }
            expect(buildings.size).toBeGreaterThan(100);
        }
    });

    test('leave a lot of one kind where nothing is built behind the street', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps('street,street').steps });
            const lots = new Map<string, Set<ArchetypeId>>();
            for (const chunk of around) {
                const lot = lotAt(seed, chunk);
                if (!lot || layout.zoneOf(chunk) !== 'street') continue;

                expect(blockAt(seed, chunk, precincts.city)).toBeUndefined();
                const { archetype } = layout.chunk(chunk);
                if (archetypes[archetype].streetPlace !== 'lot') continue;

                const key = `${lot.x},${lot.z}`;
                lots.set(key, (lots.get(key) ?? new Set()).add(archetype));
            }
            expect(lots.size).toBeGreaterThan(3);
            for (const kinds of lots.values()) expect(kinds.size).toBe(1);
        }
    });

    test('never cut into a plaza of the neon rain', () => {
        for (const seed of seeds)
            for (const chunk of around)
                if (blockAt(seed, chunk, precincts.rain)) expect(plazaAt(seed, chunk)).toBeUndefined();
    });

    test('are gone into from the street and out of again on the next', () => {
        const steps = parseSteps('street,street').steps;
        const layout = new WorldLayout(3, { ...emptySave(), steps });
        const kinds = Array.from({ length: 14 * 14 }, (_, index) => ({
            x: -8 + (index % 14),
            z: -18 + Math.floor(index / 14),
        })).flatMap((chunk) => {
            if (blockAt(3, chunk, precincts.city) === undefined || layout.zoneOf(chunk) === 'street') return [];
            const edges = layout.edgesOf(chunk);
            return [typedKeys(edges).filter((side) => edges[side].shape.kind !== 'wall').length];
        });
        expect(kinds.length).toBeGreaterThan(20);
        expect(kinds.filter((ways) => ways >= 2).length / kinds.length).toBeGreaterThan(0.8);
    });

    test('are courts on the level in the middle of the great buildings, each of one kind that suits its building', () => {
        expect(precinctsOf('school', 16)).toBeUndefined();
        expect(precinctsOf('school', 17)).toBe(precincts.innerCourts);
        expect(precinctsOf('brutalist', 18)).toBeUndefined();
        expect(precinctsOf('brutalist', 19)).toBe(precincts.lakes);
        const hosts = [
            ['school', precincts.innerCourts],
            ['hotel', precincts.innerCourts],
            ['cathedral', precincts.cloisters],
            ['brutalist', precincts.lakes],
        ] as const;
        for (const [host, set] of hosts) {
            const layout = new WorldLayout(3, { ...emptySave(), steps: parseSteps(`${host},${host}`).steps });
            const courts = new Map<string, { archetype: ArchetypeId; elevation: number }[]>();
            for (const chunk of around) {
                const block = blockAt(3, chunk, set);
                if (
                    !block ||
                    Math.max(Math.abs(chunk.x), Math.abs(chunk.z)) > 9 ||
                    layout.zoneOf(chunk) !== 'courtyard'
                )
                    continue;

                const { archetype } = layout.chunk(chunk);
                const name = `${block.x},${block.z}`;
                courts.set(name, [...(courts.get(name) ?? []), { archetype, elevation: layout.elevation(chunk) }]);
            }
            const whole = [...courts.values()].filter((rooms) => rooms.length === 4);
            expect(whole.length, host).toBeGreaterThan(1);
            for (const [first, ...others] of whole) {
                expect(archetypes[first.archetype].courtOf).toContain(host);
                for (const other of others) expect(other).toEqual(first);
            }
        }
    });

    test('are great buildings by themselves in the wild, each with a front to show it', () => {
        expect(precinctsOf('desert', 17)).toBeUndefined();
        expect(precinctsOf('desert', 18)).toBe(precincts.halls);
        expect(precinctsOf('desert', 23)).toBe(precincts.halls);
        expect(precinctsOf('desert', 24)).toBe(precincts.loneHalls);
        expect(precinctsOf('winter', 17)).toBe(precincts.bathHouses);
        expect(precinctsOf('winter', 18)).toBe(precincts.outposts);
        expect(precinctsOf('forest', 18)).toBeUndefined();
        expect(precinctsOf('forest', 19)).toBe(precincts.hothouses);
        expect(precinctsOf('cornfield', 20)).toBe(precincts.strays);
        expect(precinctsOf('cornfield', 21)).toBe(precincts.farmhouses);
        const wild: Precincts['blocks'] = {
            ...precincts.outposts.blocks,
            ...precincts.loneHalls.blocks,
            ...precincts.hothouses.blocks,
            ...precincts.strays.blocks,
        };
        for (const [ground, buildings = {}] of typedEntries(wild))
            for (const [building] of typedEntries(buildings)) expect(frontOn(ground, building), building).toBeDefined();
    });

    test('hold flats in the night city from the nineteenth edition on, and what they always did before it', () => {
        const overtaken = [
            ['street', precincts.city, precincts.streetHomes],
            ['alley', precincts.alleys, precincts.alleyHomes],
            ['megablock', precincts.rain, precincts.rainHomes],
        ] as const satisfies readonly (readonly [ZoneId, Precincts, Precincts])[];
        for (const [host, before, since] of overtaken) {
            for (const edition of [16, 17, 18] as const) {
                expect(precinctsOf(host, edition)).toBe(before);
                expect(precinctsHolding('flats', edition)).toEqual([]);
            }
            expect(precinctsOf(host, 19)).toBe(since);
            const held = new Set<ZoneId | undefined>();
            for (const chunk of around) {
                const block = blockAt(3, chunk, before);
                expect(blockAt(3, chunk, since)).toEqual(block);
                if (!block) continue;

                expect(heldIn(3, block, host, before)).not.toBe('flats');
                held.add(heldIn(3, block, host, since));
            }
            expect(held).toContain('flats');
            expect(held.size).toBeGreaterThan(3);
        }
    });

    test('are never old tenements among the neon rain from the twenty-third edition on, though the streets keep theirs', () => {
        for (const edition of [19, 20, 21, 22] as const)
            expect(precinctsOf('megablock', edition)).toBe(precincts.rainHomes);
        expect(precinctsOf('megablock', 23)).toBe(precincts.rain);
        expect(precinctsOf('street', 23)).toBe(precincts.streetHomes);
        expect(precinctsOf('alley', 23)).toBe(precincts.alleyHomes);
    });

    test('are blocks of the mainframe in the megastructure and the neon rain from the thirty-fifth edition on, behind a door', () => {
        for (const host of ['megastructure', 'megablock'] as const) {
            expect(precinctsOf(host, 34)?.blocks[host]?.mainframe).toBeUndefined();
            expect(precinctsOf(host, 35)?.blocks[host]?.mainframe).toBeGreaterThan(0);
            expect(waysBetween(host, 'mainframe', 34)).toBeUndefined();
            expect(waysBetween(host, 'mainframe', 35)?.door).toBeGreaterThan(0.5);
        }
        // The other blocks of both stand as wide open as they did.
        expect(waysBetween('megastructure', 'megablock', 35)).toEqual(waysBetween('megastructure', 'megablock', 34));
        // Every block stands where one stood before, though it may hold machines.
        for (const chunk of around)
            expect(blockAt(7, chunk, precincts.machineCourts)).toEqual(blockAt(7, chunk, precincts.courts));
    });

    test('are flats in the waste ground and houses between the gardens, from the nineteenth edition on', () => {
        for (const [host, building, kind] of [
            ['field', 'flats', precincts.panelBlocks],
            ['backyards', 'houses', precincts.houseRows],
        ] as const) {
            expect(precinctsOf(host, 18)).toBeUndefined();
            expect(precinctsOf(host, 19)).toBe(kind);
            expect(heldIn(3, { x: 0, z: 0 }, host, kind)).toBe(building);
        }
    });

    test('are houses gone into from one garden and out of into another, on the level of both', () => {
        const layout = new WorldLayout(3, { ...emptySave(), steps: parseSteps('backyards,backyards,backyards').steps });
        const houses = around.filter((chunk) => layout.zoneOf(chunk) === 'houses');
        expect(houses.length).toBeGreaterThan(20);
        const ways = houses.map((chunk) => {
            const edges = layout.edgesOf(chunk);
            return sides.filter((side) => edges[side].shape.kind !== 'wall').length;
        });
        expect(ways.filter((count) => count >= 2).length / ways.length).toBeGreaterThan(0.8);
        const steps = houses.flatMap((chunk) =>
            sides
                .map((side) => neighborOf(chunk, side))
                .filter((next) => layout.zoneOf(next) === 'backyards')
                .map((next) => Math.abs(layout.elevation(chunk) - layout.elevation(next))),
        );
        expect(steps.filter((step) => step < 0.05).length / steps.length).toBeGreaterThan(0.75);
    });
});
