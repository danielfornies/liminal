import { type ArchetypeId, archetypes, climbsIn } from '../../design/archetypes';
import { addOddities, type OddityId, oddityIds } from '../../design/oddities';
import { bedroomConfig, worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { typedKeys } from '../../shared/objects';
import { hash, SeededRandom } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { type Collider, type EdgeShape, type Seat, sides, type ZoneId, zoneIds } from '../../types/world';
import { sunkDoor, WorldLayout } from '../../world/WorldLayout';
import { blocksBodyAt, chooseFloorRegion, pushOut, regionContains, regionHeight } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import { maximumStepMeters } from '../elements/platforms';
import { buildShell } from '../shell';

const playerRadius = 0.3;
const cellMeters = 0.2;
const seeds = [3, 41, 977];
const chunksPerSeed = 8;

/** Chunks of one archetype on realistic edges: a world where every chunk is that archetype. */
const samples = (id: ArchetypeId): ChunkInfo[] =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
        return Array.from({ length: chunksPerSeed }, (_, index) =>
            layout.commitInfo({ x: 3 + (index % 4) * 2, z: -5 + Math.floor(index / 4) * 3 }),
        );
    });

/**
 * Builds a chunk as the game does, but with an oddity in every room (only `oddity`, when given), so none
 * of them ever blocks the way.
 */
const build = (info: ChunkInfo, oddity?: OddityId) => {
    const context = new ChunkContext(info);
    archetypes[info.record.archetype].build(context);
    const oddities = addOddities(context, { always: true, only: oddity });
    placedOddities.set(context, oddities);
    buildShell(context);
    return context;
};

/** Everything a collider could touch, widened by the player's radius. */
const reachOf = (collider: Collider): [number, number, number, number] => {
    const points: Vec2[] =
        collider.shape === 'box'
            ? [
                  [collider.x0, collider.z0],
                  [collider.x1, collider.z1],
              ]
            : collider.shape === 'circle'
              ? [
                    [collider.center[0] - collider.radius, collider.center[1] - collider.radius],
                    [collider.center[0] + collider.radius, collider.center[1] + collider.radius],
                ]
              : collider.shape === 'segment'
                ? [collider.from, collider.to].flatMap(([x, z]): Vec2[] => [
                      [x - collider.radius, z - collider.radius],
                      [x + collider.radius, z + collider.radius],
                  ])
                : collider.points;
    const xs = points.map(([x]) => x);
    const zs = points.map(([, z]) => z);
    return [
        Math.min(...xs) - playerRadius,
        Math.min(...zs) - playerRadius,
        Math.max(...xs) + playerRadius,
        Math.max(...zs) + playerRadius,
    ];
};

/** `bare` is the open ground itself, not a floor built on it. */
type Surface = { height: number; water: boolean; free: boolean; bare: boolean };

const graphs = new WeakMap<ChunkContext, ReturnType<typeof buildWalkGraph>>();

/** The oddities let into each built room. */
const placedOddities = new WeakMap<ChunkContext, OddityId[]>();

/** The walk graph of a built chunk, made once and shared by every test that walks it. */
const walkGraph = (context: ChunkContext) => {
    const cached = graphs.get(context);
    if (cached) return cached;
    const graph = buildWalkGraph(context);
    graphs.set(context, graph);
    return graph;
};

/**
 * Where a player can stand: every floor over each grid cell (a bridge and the pit beneath it are two),
 * each free unless a collider spanning that height is in the way.
 */
const buildWalkGraph = (context: ChunkContext) => {
    const { colliders, floorRegions, ground } = context.contents();
    const [ox, oz] = context.origin;
    const count = Math.round(context.size / cellMeters);
    const world = (index: number): Vec2 => [
        ((index % count) + 0.5) * cellMeters + ox,
        (Math.floor(index / count) + 0.5) * cellMeters + oz,
    ];
    const holes = context.floorHoles;
    const onGround = ([x, z]: Vec2) =>
        !holes.some((hole) => x - ox > hole.x0 && x - ox < hole.x1 && z - oz > hole.z0 && z - oz < hole.z1);
    const coverings = Array.from({ length: count * count }, (_, index) =>
        floorRegions.filter((region) => regionContains(region, world(index))),
    );
    const grounds = Array.from({ length: count * count }, (_, index) => ground(world(index)));
    const surfaces: Surface[][] = Array.from({ length: count * count }, (_, index) => {
        const point = world(index);
        const regionSurfaces = coverings[index].map((region) => ({
            height: regionHeight(region, point),
            water: region.water,
            bare: false,
            free: true,
        }));
        const height = grounds[index];
        const bare = onGround(point) && !regionSurfaces.some((surface) => Math.abs(surface.height - height) < 1e-6);
        return bare || !regionSurfaces.length
            ? [{ height, water: false, free: true, bare: true }, ...regionSurfaces]
            : regionSurfaces;
    });
    const cell = (value: number) => Math.min(count - 1, Math.max(0, Math.floor(value / cellMeters)));
    for (const collider of colliders) {
        const [x0, z0, x1, z1] = reachOf(collider);
        for (let i = cell(x0 - ox); i <= cell(x1 - ox); i++) {
            for (let j = cell(z0 - oz); j <= cell(z1 - oz); j++) {
                const index = j * count + i;
                if (!pushOut(world(index), playerRadius, collider)) continue;
                // The player can crouch, so a ceiling counts only where it stops a crouching body.
                for (const surface of surfaces[index])
                    if (blocksBodyAt(collider, surface.height, worldConfig.crouch.bodyHeight)) surface.free = false;
            }
        }
    }
    /** The surface the player lands on stepping into cell `index` with feet at `feet`, as physics decides. */
    const landing = (index: number, feet: number): Surface => {
        const point = world(index);
        const region = chooseFloorRegion(coverings[index], point, feet, grounds[index]);
        if (!region) return surfaces[index][0];
        const height = regionHeight(region, point);
        return surfaces[index].find((surface) => Math.abs(surface.height - height) < 1e-6) ?? surfaces[index][0];
    };
    return { count, surfaces, landing, grounds };
};

/** Surfaces reachable from the cells `starts`, each entered with the feet at its given height. */
const flood = (graph: ReturnType<typeof buildWalkGraph>, starts: [number, number][]): Set<Surface> => {
    const { count, landing } = graph;
    const seen = new Set<Surface>();
    const queue: [number, Surface][] = [];
    for (const [index, feet] of starts) {
        const surface = landing(index, feet);
        if (surface.free && !seen.has(surface)) {
            seen.add(surface);
            queue.push([index, surface]);
        }
    }
    while (queue.length) {
        const [index, from] = queue.pop() as [number, Surface];
        const [i, j] = [index % count, Math.floor(index / count)];
        for (const [di, dj] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const [ni, nj] = [i + di, j + dj];
            if (ni < 0 || nj < 0 || ni >= count || nj >= count) continue;
            const next = nj * count + ni;
            const to = landing(next, from.height);
            if (seen.has(to) || !to.free) continue;
            if (!from.water && !to.water && Math.abs(from.height - to.height) > maximumStepMeters + 1e-6) continue;
            seen.add(to);
            queue.push([next, to]);
        }
    }
    return seen;
};

/**
 * Cells just inside each opening of the chunk, by side, each with the height the feet arrive at: the
 * opening's floor, or on open land, the ground there.
 */
const openingCells = (context: ChunkContext, graph: ReturnType<typeof buildWalkGraph>) =>
    sides.flatMap((side) => {
        const edge = context.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (!span) return [];
        const { count, grounds } = graph;
        const cells: [number, number][] = [];
        const depth = Math.ceil(0.6 / cellMeters);
        for (let k = Math.ceil(span[0] / cellMeters); k < Math.floor(span[1] / cellMeters); k++) {
            for (let d = 0; d < depth; d++) {
                const [i, j] = { n: [k, d], s: [k, count - 1 - d], w: [d, k], e: [count - 1 - d, k] }[side];
                const index = j * count + i;
                const feet = context.info.ground ? grounds[index] : context.info.elevation + edge.level;
                cells.push([index, feet]);
            }
        }
        return [{ side, cells }];
    });

type Built = { info: ChunkInfo; context: ChunkContext };

/**
 * The checks every built room must pass, named `id` in failures. Rooms are built when the group starts
 * and dropped when it ends, so only one group's geometry is held at a time.
 */
const checkRooms = (id: string, buildRooms: () => Built[]): void => {
    let built: Built[] = [];
    beforeAll(() => {
        built = buildRooms();
    });
    afterAll(() => {
        for (const { context } of built) graphs.delete(context);
        built = [];
    });

    test('gives every surface a normal, which shading needs to be a number', () => {
        for (const { context } of built) {
            for (const { slot, normals } of context.mesh.entries()) {
                for (let i = 0; i < normals.length; i += 3) {
                    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
                    if (length > 0.5) continue;

                    const where = `${id} seed ${context.info.worldSeed} at ${context.info.coordinates.x},${context.info.coordinates.z}`;
                    expect.fail(`${where}: ${slot.material} has a normal of length ${length}`);
                }
            }
        }
    });

    test('keeps colliders and lights inside its chunk', () => {
        for (const { context } of built) {
            const { colliders, fixtures } = context.contents();
            const [ox, oz] = context.origin;
            const inside = (x: number, z: number) =>
                x >= ox - 0.01 && z >= oz - 0.01 && x <= ox + context.size + 0.01 && z <= oz + context.size + 0.01;
            for (const collider of colliders) {
                const where = `${id} seed ${context.info.worldSeed} at ${context.info.coordinates.x},${context.info.coordinates.z}: ${JSON.stringify(collider)}`;
                const points: Vec2[] =
                    collider.shape === 'box'
                        ? [
                              [collider.x0, collider.z0],
                              [collider.x1, collider.z1],
                          ]
                        : collider.shape === 'circle'
                          ? [collider.center]
                          : collider.shape === 'segment'
                            ? [collider.from, collider.to]
                            : collider.points;
                expect(
                    points.every(([x, z]) => inside(x, z)),
                    where,
                ).toBe(true);
            }
            for (const { position } of fixtures) {
                expect(inside(position[0], position[2])).toBe(true);
                expect(position[1]).toBeGreaterThan(-40);
            }
        }
    });

    test('gives every surface a facing', () => {
        // A zero normal turns to NaN in the shaders, and bloom spreads one such pixel over the whole frame.
        for (const { info, context } of built) {
            for (const entry of context.mesh.entries()) {
                const { normals } = entry;
                for (let index = 0; index < normals.length; index += 3) {
                    const length = Math.hypot(normals[index], normals[index + 1], normals[index + 2]);
                    if (length > 0.5) continue;
                    const where = `${id} seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z}`;
                    expect.fail(`${where}: ${JSON.stringify(entry.slot)} has a normal of length ${length}`);
                }
            }
        }
    });

    test('lets the player reach its deepest and highest floors', () => {
        for (const { info, context } of built) {
            const graph = walkGraph(context);
            const openings = openingCells(context, graph);
            if (!openings.length) continue;

            const reached = flood(
                graph,
                openings.flatMap((opening) => opening.cells),
            );
            // On open land the bare ground rolls: its highest and lowest patches are only where the slope
            // happens to run, and may be reached from the next chunk. What must be reached is what is built.
            const land = !!context.info.ground;
            const dry = graph.surfaces
                .flat()
                .filter((surface) => surface.free && !surface.water && !(land && surface.bare));
            if (!dry.length) continue;
            const heights = dry.map((surface) => surface.height);
            const where = `${id} seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z}`;
            for (const target of [Math.min(...heights), Math.max(...heights)]) {
                const level = dry.filter((surface) => Math.abs(surface.height - target) < 0.05);
                expect(
                    level.length < 12 || level.some((surface) => reached.has(surface)),
                    `${where}: floor at ${target.toFixed(2)} m out of reach`,
                ).toBe(true);
            }
        }
    });

    test('offers seats and rails at heights a body fits, and lets the player walk up to the seats', () => {
        let grounded = 0;
        const stranded: string[] = [];
        for (const { info, context } of built) {
            const where = `${id} seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z}`;
            const contents = context.contents();
            for (const seat of contents.seats) {
                expect(seat.hips[1] - seat.floor, where).toBeGreaterThan(0.25);
                expect(seat.hips[1] - seat.floor, where).toBeLessThan(1);
            }
            for (const rail of contents.rails) {
                expect(rail.top - rail.floor, where).toBeGreaterThan(0.75);
                expect(rail.top - rail.floor, where).toBeLessThan(1.3);
            }

            const graph = walkGraph(context);
            const [ox, oz] = context.origin;
            const cellOf = ([x, z]: Vec2) =>
                Math.floor((z - oz) / cellMeters) * graph.count + Math.floor((x - ox) / cellMeters);
            const starts = openingCells(context, graph).flatMap((opening) => opening.cells);
            if (contents.spawn) starts.push([cellOf(contents.spawn.position), contents.spawn.height]);
            const reached = flood(graph, starts);
            const canStandBy = (seat: Seat) => {
                for (let index = 0; index < graph.count * graph.count; index++) {
                    const x = ((index % graph.count) + 0.5) * cellMeters + ox;
                    const z = (Math.floor(index / graph.count) + 0.5) * cellMeters + oz;
                    if (Math.hypot(x - seat.hips[0], z - seat.hips[2]) > 1.25 + seat.span) continue;
                    const standing = graph.surfaces[index].some(
                        (surface) =>
                            reached.has(surface) && !surface.water && Math.abs(surface.height - seat.floor) < 0.3,
                    );
                    if (standing) return true;
                }
                return false;
            };
            // Seats adrift in a pool or floating in the air are sights, not somewhere to sit; the rest stand on a floor.
            for (const seat of contents.seats) {
                const floors = graph.surfaces[cellOf([seat.hips[0], seat.hips[2]])] ?? [];
                if (!floors.some((surface) => Math.abs(surface.height - seat.floor) < 0.15)) continue;
                grounded++;
                if (!canStandBy(seat)) stranded.push(`${where} [${seat.hips.map((v) => v.toFixed(1)).join(',')}]`);
            }
        }
        // A row of chairs packed in, or hemmed in by an oddity, may leave a few out of reach, but no more.
        expect(stranded.length, `seats out of reach: ${stranded.join(' | ')}`).toBeLessThanOrEqual(
            Math.max(3, grounded * 0.1),
        );
    });

    test('connects every opening to every other on foot', () => {
        for (const { info, context } of built) {
            const graph = walkGraph(context);
            const openings = openingCells(context, graph);
            if (openings.length < 2) continue;

            const reached = flood(graph, openings[0].cells);
            const reachedCell = ([cell, feet]: [number, number]) => {
                const surface = graph.landing(cell, feet);
                return reached.has(surface) && Math.abs(surface.height - feet) <= maximumStepMeters + 1e-6;
            };
            for (const opening of openings.slice(1)) {
                const edges = JSON.stringify(Object.fromEntries(sides.map((side) => [side, info.edges[side].shape])));
                const where = `${id} seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z} ${edges}`;
                expect(
                    opening.cells.some(reachedCell),
                    `${where}: ${opening.side} cut off from ${openings[0].side}`,
                ).toBe(true);
            }
        }
    });
};

// The house stands only beyond the bedroom door, walled in but for it: it is checked there, below.
describe.each(typedKeys(archetypes).filter((id) => id !== 'house'))('archetype %s', (id) => {
    checkRooms(id, () => samples(id).map((info) => ({ info, context: build(info) })));
});

/**
 * Rooms that climb, as the layout hands them out below a higher neighbour: those built for it in several
 * zones, the rest in their own, with one or two of their openings raised a storey or more, the rest at
 * the floor.
 */
const climbingSamples = (id: ArchetypeId): ChunkInfo[] => {
    const outdoor = zones[archetypes[id].zone].enclosure === 'outdoor';
    const zoneChoices: ZoneId[] = outdoor
        ? ['street', 'alley']
        : id === 'stairHall'
          ? ['service', 'office', 'sauna', 'palace', 'brutalist', 'nightPools', 'parking']
          : [archetypes[id].zone];
    return seeds.flatMap((seed) =>
        zoneChoices.flatMap((zone, zoneIndex) => {
            const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
            return [0, 1].map((index) => {
                const info = layout.commitInfo({ x: 2 + zoneIndex * 2, z: 7 + index * 3 });
                const random = new SeededRandom(hash(seed, zoneIndex, index, 'climb'));
                const open = sides.filter((side) => info.edges[side].shape.kind !== 'wall');
                const raised = random.shuffle(open).slice(0, Math.min(open.length - 1, random.integer(1, 2)));
                const levels = outdoor ? [1.5, 3, 4.5, 9] : [4.5, 9, 13.5];
                const edges = Object.fromEntries(
                    sides.map((side) => {
                        const edge = info.edges[side];
                        if (!raised.includes(side)) return [side, { ...edge, rise: 0, level: 0 }];
                        const level = random.pick(levels);
                        const shape: EdgeShape =
                            edge.shape.kind === 'open' && !outdoor ? { kind: 'wide', start: 5, end: 11 } : edge.shape;
                        return [side, { ...edge, shape, rise: level, level }];
                    }),
                ) as ChunkInfo['edges'];
                return { ...info, zone: zones[zone], record: { ...info.record, zone }, edges };
            });
        }),
    );
};

describe.each(typedKeys(archetypes).filter((id) => climbsIn(id, archetypes[id].zone)))('climbing %s', (id) => {
    checkRooms(`climbing ${id}`, () => climbingSamples(id).map((info) => ({ info, context: build(info) })));
});

/**
 * Rooms that descend, as the layout hands them out above a lower neighbour: one opening a door at the
 * neighbour's floor, storeys down, at each drop they take; the rest at the floor.
 */
const descendingSamples = (id: ArchetypeId): ChunkInfo[] => {
    const { descender } = archetypes[id];
    if (!descender) return [];
    const storey = 4.5;
    const drops = Array.from({ length: 6 }, (_, index) => (index + 1) * storey).filter(
        (drop) => drop > descender.drops[0] - 0.05 && drop < descender.drops[1] + 0.05,
    );
    return samples(id).map((info, index) => {
        const random = new SeededRandom(hash(info.worldSeed, index, 'descend'));
        const down = random.pick(sides);
        const drop = drops[index % drops.length];
        const edges = Object.fromEntries(
            sides.map((side) => {
                const edge = info.edges[side];
                if (side === down) return [side, { ...edge, shape: sunkDoor(), rise: -drop, level: -drop }];
                return [side, { ...edge, rise: 0, level: 0 }];
            }),
        ) as ChunkInfo['edges'];
        return { ...info, edges };
    });
};

describe.each(typedKeys(archetypes).filter((id) => archetypes[id].descender))('descending %s', (id) => {
    checkRooms(`descending ${id}`, () => descendingSamples(id).map((info) => ({ info, context: build(info) })));
});

/** A few rooms of every zone, each built as that zone's most common archetype, with only `oddity` let in. */
// No oddity finds its way into the house, the one place no longer a dream.
const oddityRooms = (oddity: OddityId): Built[] =>
    zoneIds
        .filter((zone) => zone !== 'house')
        .flatMap((zone) => {
            const [archetype] = typedKeys(archetypes)
                .filter((id) => archetypes[id].zone === zone)
                .sort((a, b) => archetypes[b].weight - archetypes[a].weight);
            return [5, 77].flatMap((seed) => {
                const layout = new WorldLayout(seed, emptySave(), { zone, archetype });
                return [0, 1].map((index) => {
                    const info = layout.commitInfo({ x: 2 + index * 3, z: 4 - index * 5 });
                    return { info, context: build(info, oddity) };
                });
            });
        });

describe.each(oddityIds)('oddity %s', (oddity) => {
    let rooms: Built[] = [];
    checkRooms(oddity, () => {
        rooms = oddityRooms(oddity);
        return rooms;
    });

    afterAll(() => {
        rooms = [];
    });

    test('finds a place in some rooms', () => {
        const placed = rooms.filter(({ context }) => placedOddities.get(context)?.includes(oddity));
        expect(placed.length, `${oddity} placed in ${placed.length} of ${rooms.length} rooms`).toBeGreaterThan(2);
    });
});

/** The house, where it stands once the player is home for real: beyond the bedroom door, the dream walked first. */
const houses = () =>
    [3, 41, 977].map((seed) => {
        const layout = new WorldLayout(seed, emptySave());
        layout.commitInfo(bedroomConfig.house);
        layout.wakeHome();
        const info = layout.commitInfo(bedroomConfig.house);
        return { info, context: build(info) };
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

    test('lets the player walk from the bedroom door to the front door and up to every door in it', () => {
        for (const { context } of houses()) {
            const graph = walkGraph(context);
            const [bedroomDoor, ...others] = openingCells(context, graph);
            expect(others).toHaveLength(0);
            const reached = flood(graph, bedroomDoor.cells);
            const doors = context.hungDoors;
            expect(doors.filter((door) => door.leadsOut)).toHaveLength(1);
            for (const door of doors) {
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

    test('is the same room for real, by day with the lamp off', () => {
        const [dream] = bedrooms();
        const layout = new WorldLayout(3, emptySave());
        layout.wakeHome();
        const real = build(layout.commitInfo({ x: 0, z: 0 }));
        expect(real.contents().colliders).toEqual(dream.contents().colliders);
        const warmLamps = (context: ChunkContext) =>
            context.contents().fixtures.filter((fixture) => fixture.position[1] > 1 && fixture.position[1] < 1.1);
        expect(warmLamps(dream)).toHaveLength(1);
        expect(warmLamps(real)).toHaveLength(0);
        const light = (context: ChunkContext) =>
            context.contents().fixtures.reduce((sum, fixture) => sum + fixture.candela, 0);
        expect(light(real)).toBeGreaterThan(light(dream) * 2);
    });

    test('wakes the player in bed, and lets them walk between the door, the bedside and the way in', () => {
        for (const context of bedrooms()) {
            const { spawn } = context.contents();
            expect(spawn?.bed).toBeDefined();
            const graph = walkGraph(context);
            const [door, ...others] = openingCells(context, graph);
            expect(others).toHaveLength(0);
            const reached = flood(graph, door.cells);
            for (const spot of [spawn?.position, spawn?.homecoming?.position]) {
                const [i, j] = (spot ?? [-1, -1]).map((value) => Math.floor(value / cellMeters));
                expect(graph.surfaces[j * graph.count + i]?.some((surface) => reached.has(surface))).toBe(true);
            }
        }
    });
});
