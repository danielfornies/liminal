import { dreamerConfig, freshDreamer } from '../../design/dreamer';
import { homecomings } from '../../design/dreamerStatue';
import { latestJourney } from '../../design/journey';
import { bedroomConfig, worldConfig } from '../../design/worldConfig';
import type { Door } from '../../types/doors';
import type { Dreamer } from '../../types/dreamer';
import type { StatueMemory } from '../../types/statue';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import type { ChunkContext } from '../ChunkContext';
import { dreamerStone } from '../props/dreamer/statue';
import { cellMeters, flood, openingCells } from '../walkGraph';
import { build, checkRooms, walkGraph } from './archetypeChecks';

/**
 * The house, where it stands once the player is home for real: beyond the bedroom door, the dream walked
 * first, as `dreamer` walked it.
 */
const houses = (dreamer?: Dreamer, statue?: StatueMemory) =>
    [3, 41, 977].map((seed) => {
        const layout = new WorldLayout(seed, emptySave());
        layout.save.dreamer = dreamer;
        layout.save.statue = statue;
        layout.commitInfo(bedroomConfig.house);
        layout.wakeHome();
        const info = layout.commitInfo(bedroomConfig.house);
        return { info, context: build(info) };
    });

/** One who fled the knocking, ran and stared at dreadful and sombre things. */
const fled = (): Dreamer => ({
    ...freshDreamer(),
    knocks: [{ door: 'a', answer: 'passed' }],
    beheld: { dreadful: 300, sombre: 100, nostalgic: 60 },
    rushing: dreamerConfig.perSign.rushing * 3,
});

/** One who opened the knocking doors, lingered and looked long at tender things. */
const faced = (): Dreamer => ({
    ...freshDreamer(),
    knocks: [{ door: 'a', answer: 'opened' }],
    beheld: { tender: 300 },
    lingering: dreamerConfig.perSign.lingering * 3,
});

describe('the house', () => {
    checkRooms('house', houses);

    // Its edge walls reach down to whatever the dream's neighbours stood at; the house within is the same.
    test('is the same house in every world', () => {
        const [first, ...others] = houses();
        for (const other of others) {
            expect(other.context.contents().colliders).toEqual(first.context.contents().colliders);
            expect(other.context.hungDoors).toEqual(first.context.hungDoors);
        }
    });

    test("always hangs the statue's coat by the front door, and nothing else with it", () => {
        for (const dreamer of [undefined, fled(), faced()])
            for (const { context } of houses(dreamer)) {
                const cloth = context.mesh.entries().find(({ slot }) => slot.material === 'fabricDark');
                const heights: number[] = [];
                const { positions } = cloth ?? { positions: [] };
                for (let i = 0; i < positions.length; i += 3)
                    if (Math.hypot(positions[i] - 1.55, positions[i + 2] - 9.18) < 0.45) heights.push(positions[i + 1]);
                const [lowest, highest] = [Math.min(...heights), Math.max(...heights)];
                expect(heights.length / 3).toBeGreaterThan(1000);
                expect(heights.length / 3).toBeLessThan(3000);
                // A coat as long as the statue's, clear of the floor.
                expect(lowest).toBeGreaterThan(0.45);
                expect(highest - lowest).toBeGreaterThan(1.05);
                expect(highest - lowest).toBeLessThan(1.25);
            }
    });

    test('lets the player walk from the bedroom door to the front door and up to every door in it', () => {
        for (const { context } of houses()) {
            const graph = walkGraph(context);
            const [bedroomDoor, ...others] = openingCells(context, graph);
            expect(others).toHaveLength(0);
            const reached = flood(graph, bedroomDoor.cells);
            const { side, span } = bedroomConfig.frontDoor;
            expect(side).toBe('w');
            const isFrontDoor = ({ center: [x, z] }: Door) => x < 0.3 && z > span[0] && z < span[1];
            expect(context.hungDoors.filter((door) => isFrontDoor(door) && !door.sealed)).toHaveLength(1);
            for (const door of context.hungDoors) {
                // A step into the room the door opens into, in front of the middle of its doorway.
                const [x, z] = [door.center[0] + door.normal[0] * 0.6, door.center[1] + door.normal[1] * 0.6];
                const index = Math.floor(z / cellMeters) * graph.count + Math.floor(x / cellMeters);
                expect(
                    graph.surfaces[index]?.some((surface) => reached.has(surface)),
                    door.key,
                ).toBe(true);
            }
        }
    });
});

describe('the house at night', () => {
    const nights = () =>
        [3, 41, 977].map((seed) => {
            const info = new WorldLayout(seed, emptySave()).commitInfo(bedroomConfig.house);
            return { info, context: build(info) };
        });
    checkRooms('house', nights);

    test('is the house by day, its furniture where it was, with a lamp and a light left on', () => {
        // Not in the first of them, where something of teak was left on a table since.
        const [, { context: night }] = nights();
        const [, { context: day }] = houses();
        const standing = ({ mesh }: ChunkContext) =>
            mesh.entries().find(({ slot }) => slot.material === 'teak')?.positions;
        expect(standing(night)).toEqual(standing(day));
        const light = (context: ChunkContext) =>
            context.contents().fixtures.reduce((sum, { candela }) => sum + candela, 0);
        expect(light(night)).toBeGreaterThan(5);
        expect(light(night)).toBeLessThan(light(day) / 2);
    });

    test('lets the player walk from the bedroom door out of the front door', () => {
        for (const { context } of nights()) {
            const graph = walkGraph(context);
            const [first, second, ...others] = openingCells(context, graph);
            expect(others).toHaveLength(0);
            const reached = flood(graph, first.cells);
            const surfaces = second.cells.map(([cell]) => graph.surfaces[cell] ?? []);
            expect(surfaces.flat().some((surface) => reached.has(surface))).toBe(true);
        }
    });
});

describe('the house come back to at night', () => {
    const { chunk, house, comesIn } = bedroomConfig;
    const nights = () =>
        [3, 41, 977].map((seed) => {
            const layout = new WorldLayout(seed, emptySave());
            layout.commitInfo(house);
            layout.save.escaped = { seconds: 0, places: 0 };
            layout.returnHome();
            const info = layout.commitInfo(house);
            return { info, context: build(info) };
        });
    checkRooms('house', nights);

    test('lets the player walk from the front door to the bedroom, and back out of neither', () => {
        for (const { context } of nights()) {
            const graph = walkGraph(context);
            const [bedroomDoor, ...others] = openingCells(context, graph);
            expect(others).toHaveLength(0);
            const reached = flood(graph, bedroomDoor.cells);
            const [i, j] = [comesIn.position[0] - house.x * 16, comesIn.position[1] - house.z * 16].map((value) =>
                Math.floor(value / cellMeters),
            );
            expect(graph.surfaces[j * graph.count + i]?.some((surface) => reached.has(surface))).toBe(true);
        }
    });

    test('is dark but for what comes through the bedroom door', () => {
        for (const { context } of nights()) {
            // Moonlight at the windows is blue, lamplight is not.
            const lit = context
                .contents()
                .fixtures.filter(({ candela, color }) => candela > 0 && color >> 16 > (color & 0xff));
            expect(lit).toHaveLength(1);
            expect(lit[0].position[2] - context.origin[1]).toBeGreaterThan(15);
        }
    });

    test('has its bedside lamp on, and the bed to lie down in', () => {
        const layout = new WorldLayout(3, emptySave());
        layout.commitInfo(chunk);
        layout.returnHome();
        const { spawn, fixtures } = build(layout.commitInfo(chunk)).contents();
        expect(spawn?.bed).toBeDefined();
        const lit = fixtures.filter(({ candela }) => candela > 0).map(({ position }) => position[1] - layout.homeFloor);
        expect(lit.some((height) => height > 1 && height < 1.1)).toBe(true);
    });
});

describe('the house one who fled comes home to', () => {
    checkRooms('house', () => houses(fled()));
});

describe('the house one who faced the dream comes home to', () => {
    checkRooms('house', () => houses(faced()));
});

describe('the house one who ran from the statue comes home to', () => {
    const { trusted, estranged } = homecomings;
    checkRooms('house', () => houses(undefined, estranged));

    test('has the statue out in the garden, and its coat nowhere in the house', () => {
        for (const { info, context } of houses(undefined, estranged)) {
            expect(info.echo).toEqual({ tones: [], estranged: true, worn: 1 });
            const drawn = (material: string) =>
                context.mesh.entries().find(({ slot }) => slot.material === material)?.positions ?? [];
            const stone = drawn(dreamerStone);
            expect(stone.length / 9).toBeGreaterThan(25_000);
            for (let i = 0; i < stone.length; i += 3) expect(stone[i]).toBeGreaterThan(9.7);
            const cloth = drawn('fabricDark');
            for (let i = 0; i < cloth.length; i += 3)
                expect(Math.hypot(cloth[i] - 1.55, cloth[i + 2] - 9.18)).toBeGreaterThan(0.45);
        }
    });

    test('has the statue hardly come apart where it was settled before it did', () => {
        const [{ info, context }] = houses(undefined, estranged);
        const { worn: _, ...echo } = info.echo ?? { tones: [] };
        /** How far apart its stone reaches along the wall it stands at. */
        const widthOf = ({ mesh }: typeof context): number => {
            const stone = mesh.entries().find(({ slot }) => slot.material === dreamerStone)?.positions ?? [];
            let [least, most] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
            for (let i = 2; i < stone.length; i += 3)
                [least, most] = [Math.min(least, stone[i]), Math.max(most, stone[i])];
            return most - least;
        };
        expect(widthOf(build({ ...info, echo }))).toBeLessThan(widthOf(context) - 0.02);
    });

    test('stays within what one room may cost', () => {
        const [{ context }] = houses(undefined, estranged);
        const triangles = context.mesh.entries().reduce((sum, { positions }) => sum + positions.length / 9, 0);
        expect(triangles).toBeLessThan(150_000);
        expect(context.contents().fixtures.length).toBeLessThanOrEqual(32);
    });

    test('is the house it always was for anyone else', () => {
        const [plain] = houses();
        const [trusting] = houses(undefined, trusted);
        expect(trusting.info.echo).toEqual({ tones: [] });
        expect(trusting.context.mesh.entries()).toEqual(plain.context.mesh.entries());
        expect(trusting.context.contents().colliders).toEqual(plain.context.contents().colliders);
    });

    test('never changes once it stands, whatever the statue is told afterwards', () => {
        const layout = new WorldLayout(3, emptySave());
        layout.save.statue = { ...estranged };
        layout.wakeHome();
        layout.save.statue = { ...trusted };
        layout.wakeHome();
        expect(layout.commitInfo(bedroomConfig.house).echo?.estranged).toBe(true);
    });
});

describe('what the dream leaves in the house', () => {
    test('is nothing for a dream that left nothing', () => {
        const [plain] = houses();
        const [walked] = houses(freshDreamer());
        expect(walked.info.echo).toEqual({ tones: [] });
        expect(walked.context.mesh.entries()).toEqual(plain.context.mesh.entries());
    });

    test('shows in the paintings and the small things, each dream its own', () => {
        const [plain] = houses();
        const [fleeing] = houses(fled());
        const [facing] = houses(faced());
        expect(fleeing.info.echo).toEqual({
            tones: ['dreadful', 'sombre', 'nostalgic'],
            knocks: 'passed',
            pace: 'rushing',
        });
        for (const house of [fleeing, facing]) {
            expect(house.context.mesh.entries()).not.toEqual(plain.context.mesh.entries());
            expect(house.context.contents().colliders).toEqual(plain.context.contents().colliders);
        }
        expect(fleeing.context.mesh.entries()).not.toEqual(facing.context.mesh.entries());
    });
});

describe('the bedroom', () => {
    const bedrooms = () =>
        [3, 41, 977].map((seed) => build(new WorldLayout(seed, emptySave()).commitInfo({ x: 0, z: 0 })));

    test('is the same room in every world', () => {
        const [first, ...others] = bedrooms();
        for (const other of others) {
            expect(other.mesh.entries()).toEqual(first.mesh.entries());
            expect(other.contents()).toMatchObject({
                spawn: first.contents().spawn,
                colliders: first.contents().colliders,
            });
        }
    });

    // Setting off from a home no street runs by, by night, and from one on a street, by day.
    test.each([48, latestJourney] as const)(
        'is the same room for real, by day with the lamp off (journey %i)',
        (journey) => {
            const layout = new WorldLayout(3, { ...emptySave(), journey });
            const dream = build(layout.commitInfo({ x: 0, z: 0 }));
            layout.wakeHome();
            const real = build(layout.commitInfo({ x: 0, z: 0 }));
            // But for the wall with the window in it, a hole onto the street on the day the dream sets off.
            const standing = (context: ChunkContext) =>
                context
                    .contents()
                    .colliders.filter(
                        (collider) => collider.shape !== 'box' || collider.x1 > worldConfig.wallHalfThickness,
                    );
            expect(standing(real)).toEqual(standing(dream));
            const isNight = journey !== latestJourney;
            const warmLamps = (context: ChunkContext) =>
                context.contents().fixtures.filter((fixture) => fixture.position[1] > 1 && fixture.position[1] < 1.1);
            expect(warmLamps(dream)).toHaveLength(isNight ? 1 : 0);
            expect(warmLamps(real)).toHaveLength(0);
            const light = (context: ChunkContext) =>
                context.contents().fixtures.reduce((sum, fixture) => sum + fixture.candela, 0);
            if (isNight) expect(light(real)).toBeGreaterThan(light(dream) * 2);
        },
    );

    test('keeps, for real, what the dreamer could not stop looking at, and is otherwise as it was', () => {
        const realFor = (stared: Dreamer['stared']) => {
            const layout = new WorldLayout(3, emptySave());
            layout.save.dreamer = { ...freshDreamer(), stared };
            layout.wakeHome();
            return build(layout.commitInfo({ x: 0, z: 0 }));
        };
        const plain = realFor([]);
        for (const motif of [
            { kind: 'thing', id: 'doll' },
            { kind: 'animal', species: 'horse' },
            { kind: 'painting', subject: 'moon' },
        ] as const) {
            const kept = realFor([{ motif, seconds: 60 }]);
            expect(kept.info.echo?.kept).toEqual(motif);
            expect(kept.mesh.entries(), motif.kind).not.toEqual(plain.mesh.entries());
            // A figurine keeps an animal's collider, up on the bedside table out of anyone's way.
            const added = kept.contents().colliders.length - plain.contents().colliders.length;
            expect(added).toBe(motif.kind === 'animal' ? 1 : 0);
        }
        expect(realFor([{ motif: { kind: 'oddity', id: 'curtain' }, seconds: 60 }]).mesh.entries()).toEqual(
            plain.mesh.entries(),
        );
    });

    test('wakes the player in bed, and lets them walk between the door and the bedside', () => {
        for (const context of bedrooms()) {
            const { spawn } = context.contents();
            expect(spawn?.bed).toBeDefined();
            const graph = walkGraph(context);
            const [door, ...others] = openingCells(context, graph);
            expect(others).toHaveLength(0);
            const reached = flood(graph, door.cells);
            const [i, j] = (spawn?.position ?? [-1, -1]).map((value) => Math.floor(value / cellMeters));
            expect(graph.surfaces[j * graph.count + i]?.some((surface) => reached.has(surface))).toBe(true);
        }
    });
});
