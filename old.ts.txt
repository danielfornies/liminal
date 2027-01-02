/**
 * The checks every built room must pass, shared by the files that run them: `archetypes.N.test.ts` deal out
 * every archetype, climbing and descending room, oddity and overgrown zone, and `house.test.ts` checks the
 * house and bedroom.
 */
import { dealt } from '../../../scripts/tests/dealt';
import { type ArchetypeId, archetypes, climbsIn } from '../../design/archetypes';
import type { Archetype } from '../../design/archetypes/archetype';
import { fenceGreen } from '../../design/archetypes/hillEstate';
import { leaveMark } from '../../design/moodMarks';
import { addOddities, type OddityId, oddityIds } from '../../design/oddities';
import { heightFromAfar } from '../../design/standingHeights';
import { zones } from '../../design/zones';
import { typedKeys } from '../../shared/objects';
import { hash, SeededRandom } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { type EdgeShape, type Seat, sides, type ZoneId, zoneIds } from '../../types/world';
import { sunkDoor, WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { joinedUp } from '../joinedUp';
import { buildShell } from '../shell';
import {
    buildWalkGraph,
    cellMeters,
    flood,
    isEntered,
    openingCells,
    openingGroups,
    type WalkGraph,
} from '../walkGraph';
import { heldByTurns, roomsUnderTest, someRoomsOnly, testedAt } from './roomsUnderTest';

/**
 * How much taller or lower a room may stand than its stand-in, in metres or as a share of its height: a storey and a bit, since
 * some halls climb one more than they are asked to, and some recipes pick their height.
 */
const mostOff = { taller: 5.6, lower: 7.1, share: 0.2 } as const;

const seeds = [3, 41, 977];
const chunksPerSeed = 8;

/** Chunks of one archetype on realistic edges, half of them held hard by their mood: a world where every chunk is that archetype. */
const samples = (id: ArchetypeId): ChunkInfo[] =>
    seeds.flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
        return Array.from({ length: chunksPerSeed }, (_, index) =>
            heldByTurns(
                layout.commitInfo(testedAt(id, { x: 3 + (index % 4) * 2, z: -5 + Math.floor(index / 4) * 3 })),
                index,
            ),
        );
    });

/**
 * Builds a chunk as the game does, its doorways joined up, but with an oddity in every room (only `oddity`, when given), so none
 * of them ever blocks the way.
 */
export const build = (info: ChunkInfo, oddity?: OddityId) =>
    joinedUp(info, (climbsFailed) => {
        const context = new ChunkContext(info, 1, climbsFailed);
        archetypes[info.record.archetype].build(context);
        fenceGreen(context);
        const oddities = addOddities(context, { always: true, only: oddity });
        placedOddities.set(context, oddities);
        leaveMark(context);
        buildShell(context);
        return context;
    });

const graphs = new WeakMap<ChunkContext, WalkGraph>();

/** The oddities let into each built room. */
const placedOddities = new WeakMap<ChunkContext, OddityId[]>();

/** The walk graph of a built chunk, made once and shared by every test that walks it. */
export const walkGraph = (context: ChunkContext) => {
    const cached = graphs.get(context);
    if (cached) return cached;
    const graph = buildWalkGraph(context);
    graphs.set(context, graph);
    return graph;
};

type Built = { info: ChunkInfo; context: ChunkContext };

const buildEach = (infos: ChunkInfo[]): Built[] => infos.map((info) => ({ info, context: build(info) }));

/**
 * The checks every built room must pass, named `id` in failures. Rooms are built when the group starts
 * and dropped when it ends, so only one group's geometry is held at a time.
 */
export const checkRooms = (id: string, buildRooms: () => Built[]): void => {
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
                expect(position[1]).toBeGreaterThan((context.info.record.elevation ?? 0) - 40);
            }
        }
    });

    test('stands as high as it does from afar', () => {
        for (const { info, context } of built) {
            if (context.isOutdoor) continue;

            const [high, afar] = [context.ceilingHeight, heightFromAfar(info)];
            const where = `${id} seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z} (raisedRooms in design/standingHeights.ts)`;
            expect(high - afar, where).toBeLessThanOrEqual(Math.max(mostOff.taller, high * mostOff.share));
            expect(afar - high, where).toBeLessThanOrEqual(Math.max(mostOff.lower, high * mostOff.share));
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
            Math.max(4, grounded * 0.1),
        );
    });

    test('connects every opening to every other on foot', () => {
        for (const { info, context } of built) {
            const { isLedged }: Archetype = archetypes[info.record.archetype];
            if (isLedged) continue;

            const graph = walkGraph(context);
            for (const openings of openingGroups(context, graph)) {
                if (openings.length < 2) continue;

                const reached = flood(graph, openings[0].cells);
                for (const opening of openings.slice(1)) {
                    const edges = JSON.stringify(
                        Object.fromEntries(sides.map((side) => [side, info.edges[side].shape])),
                    );
                    const where = `${id} seed ${info.worldSeed} at ${info.coordinates.x},${info.coordinates.z} ${edges}`;
                    expect(
                        isEntered(graph, reached, opening.cells),
                        `${where}: ${opening.side} cut off from ${openings[0].side}`,
                    ).toBe(true);
                }
            }
        }
    });
};

/** The zones a climbing room is checked in: several for those shared between zones, else its own. */
const climbedIn = (id: ArchetypeId): ZoneId[] => {
    if (zones[archetypes[id].zone].enclosure === 'outdoor') return ['street', 'alley'];
    if (id !== 'stairHall' && id !== 'spiralHall') return [archetypes[id].zone];

    return ['service', 'office', 'sauna', 'palace', 'brutalist', 'nightPools', 'parking', 'spa', 'megastructure'];
};

/** The room of `info` built in `zone`, at `most` so many of its openings raised to one of `levels`, the rest at the floor. */
const raisedIn = (
    info: ChunkInfo,
    zone: ZoneId,
    random: SeededRandom,
    climbOf: (outdoor: boolean) => { most: number; levels: readonly number[] },
): ChunkInfo => {
    const outdoor = zones[archetypes[info.record.archetype].zone].enclosure === 'outdoor';
    const open = sides.filter((side) => info.edges[side].shape.kind !== 'wall');
    // A front on the sea always meets the beach on the level.
    const climbed = random.shuffle(open.filter((side) => info.edges[side].neighbor.zone !== 'sea'));
    const { most, levels } = climbOf(outdoor);
    const raised = climbed.slice(0, Math.min(open.length - 1, most));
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
};

/**
 * Rooms that climb, as the layout hands them out below a higher neighbour: those built for it in several
 * zones, the rest in their own, with one or two of their openings raised a storey or more, the rest at
 * the floor.
 */
export const climbingSamples = (id: ArchetypeId): ChunkInfo[] => {
    const zoneChoices = climbedIn(id);
    return seeds.flatMap((seed) =>
        zoneChoices.flatMap((zone, zoneIndex) => {
            const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
            return [0, 1].map((index) => {
                const info = layout.commitInfo(testedAt(id, { x: 2 + zoneIndex * 2, z: 7 + index * 3 }));
                const random = new SeededRandom(hash(seed, zoneIndex, index, 'climb'));
                return raisedIn(info, zone, random, (outdoor) => ({
                    most: random.integer(1, 2),
                    levels: outdoor ? [1.5, 3, 4.5, 9] : [4.5, 9, 13.5],
                }));
            });
        }),
    );
};

/**
 * Rooms with up to three doorways raised to nearly one height, at no storey of their own, as where caves meet rolling
 * land. A stair to each would run through the next, so these are the rooms whose doorways are likeliest cut off.
 */
const nearlyLevelSamples = (id: ArchetypeId): ChunkInfo[] =>
    seeds.map((seed, seedIndex) => {
        const zoneChoices = climbedIn(id);
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
        const info = layout.commitInfo(testedAt(id, { x: 4, z: 7 }));
        const random = new SeededRandom(hash(seed, 'nearlyLevel'));
        const lowest = random.integer(4, 30) / 2;
        return raisedIn(info, zoneChoices[seedIndex % zoneChoices.length], random, () => ({
            most: 3,
            levels: [0, 0.5, 1, 1.5, 2].map((above) => lowest + above),
        }));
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

/** The most common room of `zone`. */
const commonestIn = (zone: ZoneId): ArchetypeId => {
    const [archetype] = typedKeys(archetypes)
        .filter((id) => archetypes[id].zone === zone)
        .sort((a, b) => archetypes[b].weight - archetypes[a].weight);
    return archetype;
};

/** A few rooms of every zone, each built as that zone's most common archetype, with only `oddity` let in. */
// No oddity finds its way into the house, the one place no longer a dream.
const oddityRooms = (oddity: OddityId): Built[] =>
    zoneIds
        .filter((zone) => zone !== 'house')
        .flatMap((zone) => {
            const archetype = commonestIn(zone);
            return [5, 77].flatMap((seed) => {
                const layout = new WorldLayout(seed, emptySave(), { zone, archetype });
                return [0, 1].map((index) => {
                    const info = layout.commitInfo({ x: 2 + index * 3, z: 4 - index * 5 });
                    return { info, context: build(info, oddity) };
                });
            });
        });

/**
 * A third of the rooms each archetype's own checks build, of `zone`'s most common and its rarest, with nature
 * turned as far as it goes: enough rooms that a few seats a room leaves out of reach anyway weigh as there.
 */
const overgrownRooms = (zone: ZoneId): Built[] => {
    const rooms = typedKeys(archetypes).filter((id) => archetypes[id].zone === zone && archetypes[id].weight > 0);
    const rarest = rooms.sort((a, b) => archetypes[a].weight - archetypes[b].weight)[0];
    return [...new Set([commonestIn(zone), rarest])].flatMap((archetype) =>
        samples(archetype)
            .filter((_, index) => index % 3 === 0)
            .map((sample) => {
                const info = { ...sample, overgrowth: 1 };
                return { info, context: build(info) };
            }),
    );
};

const checkOddity = (oddity: OddityId): void => {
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

    test('leaves something with a tone to look at wherever it went in', () => {
        const placed = rooms.filter(({ context }) => placedOddities.get(context)?.includes(oddity));
        const toned = placed.filter(({ context }) =>
            [...context.sights, ...context.lesserSights].some((sight) => sight.tone),
        );
        expect(toned.length, `${oddity} left a sight in ${toned.length} of ${placed.length} rooms`).toBe(placed.length);
    });
};

/** Every group of rooms checked, each named as its failures are. */
const roomGroups: { title: string; check: () => void }[] = [
    // The house and the hallways stand only where the layout lays them: house.test.ts and homeHallways.test.ts
    // check them there.
    ...roomsUnderTest
        .filter((id) => id !== 'house' && id !== 'homeHallway')
        .map((id) => ({ title: `archetype ${id}`, check: () => checkRooms(id, () => buildEach(samples(id))) })),
    ...roomsUnderTest
        .filter((id) => climbsIn(id, archetypes[id].zone))
        .map((id) => ({
            title: `climbing ${id}`,
            check: () =>
                checkRooms(`climbing ${id}`, () => buildEach([...climbingSamples(id), ...nearlyLevelSamples(id)])),
        })),
    ...roomsUnderTest
        .filter((id) => archetypes[id].descender)
        .map((id) => ({
            title: `descending ${id}`,
            check: () => checkRooms(`descending ${id}`, () => buildEach(descendingSamples(id))),
        })),
    // An oddity is checked in rooms of every zone, so only when every room is.
    ...(someRoomsOnly ? [] : oddityIds).map((oddity) => ({
        title: `oddity ${oddity}`,
        check: () => checkOddity(oddity),
    })),
    // Nature never turns at home.
    ...zoneIds
        .filter((zone) => zone !== 'house' && zone !== 'bedroom' && zone !== 'realBedroom')
        .filter((zone) => roomsUnderTest.some((id) => archetypes[id].zone === zone))
        .map((zone) => ({
            title: `overgrown ${zone}`,
            check: () => checkRooms(`overgrown ${zone}`, () => overgrownRooms(zone)),
        })),
];

const shareFiles = Object.keys(import.meta.glob('./archetypes.*.test.ts'));

/** Checks the groups of rooms dealt to the file at `fileUrl`. */
export const checkRoomShare = (fileUrl: string): void => {
    const groups = dealt(roomGroups, fileUrl, shareFiles);
    for (const group of groups) describe(group.title, group.check);
    // Vitest fails a file with no tests, as this one is left when only some rooms are built.
    if (groups.length === 0) test.skip('builds no room of those under test', () => {});
};
