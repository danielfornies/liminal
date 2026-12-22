import type { ChunkContext } from '../../construction/ChunkContext';
import { addBasement, type Basement } from '../../construction/elements/basement';
import { addBulb, addTubeLight, tubeReach } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import {
    buildFloorPlan,
    type FloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addCeilingPipe, addShelving, addTank } from '../../construction/props/basementProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { addAirHandler } from '../../construction/props/plantProps';
import {
    addBoiler,
    addChangingCabin,
    addCleaningTrolley,
    addCrashRail,
    addDoorSurround,
    addLaundryCart,
    addLockerBank,
    addMopBucket,
    addPumpUnit,
    addSafetySigns,
    addServiceBench,
    addServiceDrum,
    addShowerStall,
    addWashstand,
    addWetFloorSign,
    addWorkbench,
} from '../../construction/props/serviceProps';
import { addBench, addPlant } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectsOverlap, unionRect } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { maybeDaylight } from './bathRecipes';
import {
    addRoomWallPanel,
    alongRoomWall,
    backWallOf,
    corridorSoffit,
    doorApproaches,
    doorSidesOf,
    dressCore,
    freeInRoom,
    lightPlan,
    lowerCorridors,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    anyWay,
    askew,
    axisFrame,
    type CellularPlan,
    cellularPlan,
    claimAgainstRoomWall,
    forwardOf,
    interiorWallHalfThickness,
    nudged,
} from './recipes';
import { servicePlaceArchetypes } from './servicePlaces';

/** A bench to sit on to change: the spa's teak-slatted one, or one of the changing room's own. */
const addBenchHere = (context: ChunkContext, placement: PropPlacement, length: number): void => {
    if (context.random.chance(0.5)) addBench(context, placement, length);
    else addServiceBench(context, placement, length);
};

/**
 * Whatever the cleaners left in a room: a mop in its bucket, a trolley, a laundry cart, a drum, a wet floor
 * sign, a plant nobody waters.
 */
const leaveCleaning = (context: ChunkContext): void => {
    const { random, size } = context;
    const kind = random.weighted({ mop: 2, trolley: 2, cart: 1.4, drum: 1, sign: 1, plant: 1.2, none: 1.2 });
    if (kind === 'none') return;

    for (let attempt = 0; attempt < 6; attempt++) {
        const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        if (!context.placement.claim(rectAround(position, 0.7))) continue;

        const placement = anyWay(random, position);
        if (kind === 'mop') addMopBucket(context, placement);
        else if (kind === 'trolley') addCleaningTrolley(context, placement);
        else if (kind === 'cart') addLaundryCart(context, placement);
        else if (kind === 'drum') addServiceDrum(context, placement);
        else if (kind === 'sign') addWetFloorSign(context, placement);
        else addPlant(context, placement, random.range(0.7, 1.3));
        return;
    }
};

/** Changing rooms off a corridor or round a block: rooms a few metres across, mostly longer than wide. */
const changingPlan: PlanStyle = {
    layouts: { spine: 3, ring: 1 },
    corridorWidth: [1.8, 2.4],
    roomWidth: [3.2, 6.5],
    roomDepth: 5.5,
    hall: 0.2,
    door: { width: 1.1, height: 2.1 },
    locked: 0.15,
    connecting: 0.2,
    core: { rooms: 2, sealed: 1 },
};

type ChangingKind = 'lockers' | 'showers' | 'washroom' | 'cabins' | 'stores';

/** A bench `length` long down the middle of `room`, along its length, where the floor is free. */
const middleBench = (context: ChunkContext, room: PlanRoom, length: number): void => {
    const { axis } = roomShape(room);
    const centre = roomCentre(room);
    const footprint = axis === 'x' ? rectAround(centre, length / 2, 0.25) : rectAround(centre, 0.25, length / 2);
    if (length >= 1 && context.placement.claim(footprint))
        addBenchHere(context, nudged(context.random, { position: centre, turns: axis === 'x' ? 0 : 1 }, 0.03), length);
};

/**
 * Back-to-back locker banks down the middle of `room`, with a bench either side facing them, as long as
 * the floor allows and kept clear of the doorways. False where none fits.
 */
const lockerIslandIn = (context: ChunkContext, room: PlanRoom): boolean => {
    const { long, axis } = roomShape(room);
    const centre = roomCentre(room);
    const frame = axisFrame(axis);
    const [along, across] = axis === 'x' ? centre : [centre[1], centre[0]];
    for (const length of [long - 2.8, long - 4, long - 5.2]) {
        if (length < 1.6) return false;
        for (const shift of [0, 0.6, -0.6, 1.2, -1.2]) {
            const at = along + shift;
            const island = frame.rect([at - length / 2, at + length / 2], [across - 1.5, across + 1.5]);
            if (!context.placement.isFree(island)) continue;
            context.placement.reserve(island);
            for (const sign of [1, -1] as const) {
                addLockerBank(
                    context,
                    { position: frame.point(at, across + sign * 0.5), turns: frame.facingAcross(sign) },
                    length,
                );
                addBenchHere(
                    context,
                    nudged(
                        context.random,
                        { position: frame.point(at, across + sign * 1.25), turns: frame.facingAcross(sign) },
                        0.03,
                        0.04,
                    ),
                    length - 0.4,
                );
            }
            return true;
        }
    }
    return false;
};

/** Lockers round a changing room's walls, an island of them down a wide one, benches to sit on to change. */
const fitLockers = (context: ChunkContext, room: PlanRoom): void => {
    const { short, long } = roomShape(room);
    const { long: longSides, ends } = roomSides(room);
    const wallLockers = (side: Side) =>
        alongRoomWall(context, room, side, 1.6, [1.6, 0.5], (placement) => addLockerBank(context, placement, 1.6), 0.5);
    if (short >= 4.7 && lockerIslandIn(context, room)) {
        if (short >= 5.6) for (const side of longSides) wallLockers(side);
    } else if (short >= 3.4) {
        for (const side of longSides) wallLockers(side);
        middleBench(context, room, long - 2.4);
    } else {
        const side = context.random.pick(longSides);
        wallLockers(side);
        const bench = claimAgainstRoomWall(context, room.rect, side, [Math.min(3, long - 1.6), 0.5], 1.1);
        if (bench) addBenchHere(context, nudged(context.random, bench, 0.03), Math.min(3, long - 1.6));
    }
    const doors = doorSidesOf(room);
    const blank = ends.filter((side) => !doors.includes(side));
    const lockered = long >= 4 ? blank : [];
    for (const side of lockered) wallLockers(side);
    // A mirror goes up only on an end the lockers have left bare.
    const end = blank.find((side) => !lockered.includes(side));
    if (end && context.random.chance(0.5)) addRoomWallPanel(context, room, end, 1.2, [1.1, 2], 'chrome', 'metalDark');
    if (context.random.chance(0.3)) leaveCleaning(context);
};

/** Shower stalls down one long wall, or both where the room is wide enough, and a drain down the middle. */
const fitShowers = (context: ChunkContext, room: PlanRoom): void => {
    const { short, long, axis } = roomShape(room);
    const { long: longSides } = roomSides(room);
    const stalls = (side: Side) =>
        alongRoomWall(context, room, side, 1.3, [1.2, 1.4], (placement) => addShowerStall(context, placement), 0.1);
    // Both long walls where the room is wide enough; otherwise whichever takes them, the other if one cannot.
    const [first, second] = context.random.shuffle([...longSides]);
    if (stalls(first) === 0 || short >= 3.4) stalls(second);
    const centre = roomCentre(room);
    const { random } = context;
    const gutter = random.range(0.06, 0.14);
    const drain =
        axis === 'x' ? rectAround(centre, long / 2 - 0.8, gutter) : rectAround(centre, gutter, long / 2 - 0.8);
    context.mesh.level(random.pick(['metalDark', 'grating', 'metalRust'] as const), drain, 0.003);
    if (random.chance(0.4)) {
        const reach = random.range(0.6, 1.4);
        addPuddle(context, centre, axis === 'x' ? [reach, 0.3] : [0.3, reach], {
            material: 'darkWater',
            height: 0.005,
        });
    }
    // Somewhere to sit and dry between the stalls and the door, or a sign for the wet floor.
    if (short >= 3 && random.chance(0.4)) middleBench(context, room, Math.min(2.4, long - 2.4));
    else if (random.chance(0.4)) leaveCleaning(context);
};

/** A washstand of basins down a long wall under one long mirror. */
const fitWashroom = (context: ChunkContext, room: PlanRoom): void => {
    const { long } = roomShape(room);
    for (const side of context.random.shuffle([...roomSides(room).long])) {
        const length = Math.min(5.4, long - 1.4);
        const stand = claimAgainstRoomWall(context, room.rect, side, [length, 0.6], 0);
        if (!stand) continue;
        addWashstand(context, stand, length);
        addRoomWallPanel(context, room, side, length, [1.15, 2], 'chrome', 'metalDark');
        // A second row on the far wall where the room is wide enough, shorter and less often kept up.
        const { short } = roomShape(room);
        if (short >= 4 && context.random.chance(0.4)) {
            const other = oppositeSide[side];
            const short2 = Math.min(3.6, long - 2);
            const second = claimAgainstRoomWall(context, room.rect, other, [short2, 0.6], 0, 0, doorApproaches(room));
            if (second) addWashstand(context, second, short2);
        }
        if (context.random.chance(0.4)) leaveCleaning(context);
        return;
    }
};

/** A row of curtained changing cabins down a long wall, a bench in the middle where there is room. */
const fitCabins = (context: ChunkContext, room: PlanRoom): void => {
    const { short, long } = roomShape(room);
    const side = context.random.pick(roomSides(room).long);
    alongRoomWall(context, room, side, 1.1, [1.1, 1.3], (placement) => addChangingCabin(context, placement), 0);
    if (short >= 3.6) {
        const bench = claimAgainstRoomWall(context, room.rect, oppositeSide[side], [Math.min(3, long - 1.6), 0.5], 0.3);
        if (bench) addBenchHere(context, nudged(context.random, bench, 0.03), Math.min(3, long - 1.6));
    }
    if (context.random.chance(0.35)) leaveCleaning(context);
};

/** What a room of the changing rooms is for: the main room as `main` asks, the rest drawn from `odds`. */
const fitChangingRoom = (context: ChunkContext, room: PlanRoom, kind: ChangingKind): void => {
    const { short, long } = roomShape(room);
    if (kind === 'stores' || short < 2.4 || long < 3) furnishServiceRoom(context, room);
    else if (kind === 'lockers') fitLockers(context, room);
    else if (kind === 'showers') fitShowers(context, room);
    else if (kind === 'washroom') fitWashroom(context, room);
    else fitCabins(context, room);
};

/**
 * A suite of changing rooms off a corridor: the largest room is `main`, the others lockers, showers,
 * washrooms, cabins or stores by `odds`. `halls` are open floor the rooms are laid round, such as a
 * stairwell's landing.
 */
const changingSuite = (
    context: ChunkContext,
    main: ChangingKind,
    odds: Record<ChangingKind, number>,
    halls?: Rect[],
): void => {
    maybeDaylight(context, 0.35, { layout: 'clerestory', glass: 'backlitGlassBlock', walls: 1 });
    const plan = layFloorPlan(context, changingPlan, { halls });
    buildFloorPlan(context, plan, { leaf: 'metalPaint', casing: 'metalDark', leafOpen: 0.7 });
    dressCore(context, plan, 'metalPaint');
    if (!context.stairwells.length) lowerCorridors(context, plan);
    const rooms = openRooms(plan);
    const area = (room: PlanRoom) => roomShape(room).short * roomShape(room).long;
    const largest = rooms.reduce<PlanRoom | undefined>(
        (best, room) => (!best || area(room) > area(best) ? room : best),
        undefined,
    );
    for (const room of rooms) fitChangingRoom(context, room, room === largest ? main : context.random.weighted(odds));
    lightPlan(context, plan, {
        spacing: 3.6,
        odds: { flickering: 0.12, dead: 0.12 },
        budget: 16,
        soffit: !context.stairwells.length,
        corridor: (point, axis, state) => addTubeLight(context, point, axis, state),
        reach: tubeReach,
        room: (room, state) => {
            const { long, axis } = roomShape(room);
            const [x, z] = roomCentre(room);
            const offsets = long >= 5 ? [-long / 4, long / 4] : [0];
            for (const offset of offsets)
                addTubeLight(context, axis === 'x' ? [x + offset, z] : [x, z + offset], axis, state);
        },
        roomOdds: 0.9,
    });
    if (context.random.chance(0.5)) leaveCleaning(context);
};

const lockerRoom: Archetype = {
    zone: 'service',
    label: 'Locker room',
    weight: 3,
    build: (context) =>
        changingSuite(context, 'lockers', { lockers: 3, showers: 2, washroom: 1.5, cabins: 1.5, stores: 0.6 }),
};

const showers: Archetype = {
    zone: 'service',
    label: 'Showers',
    weight: 2,
    build: (context) =>
        changingSuite(context, 'showers', { showers: 3, lockers: 2, washroom: 1.5, cabins: 1, stores: 0.4 }),
};

/** The runs of a corridor wall, `from` to `to` along it, that no doorway in `blocked` crosses and are at least a metre long. */
const clearRuns = (from: number, to: number, blocked: Vec2[]): Vec2[] => {
    const runs: Vec2[] = [];
    let cursor = from;
    for (const [start, end] of [...blocked].sort((a, b) => a[0] - b[0])) {
        if (start - cursor >= 1) runs.push([cursor, start]);
        cursor = Math.max(cursor, end);
    }
    if (to - cursor >= 1) runs.push([cursor, to]);
    return runs;
};

/**
 * What a service corridor keeps on its walls: a crash rail and kick plate between the doorways, steel guards
 * on the jambs and a plate over each lintel, a row of notices on a stretch of wall and a trolley parked
 * against the rail.
 */
const fitServiceCorridor = (context: ChunkContext, { rooms, frame, corridor }: CellularPlan): void => {
    const { random, size } = context;
    for (const { wall, toward } of [
        { wall: corridor[0], toward: 1 },
        { wall: corridor[1], toward: -1 },
    ] as const) {
        const face = wall + toward * interiorWallHalfThickness;
        const turns = frame.facingAcross(toward);
        const doorways = rooms.flatMap((room) => (room.doorway?.into === -toward ? [room.doorway] : []));
        for (const { span } of doorways)
            addDoorSurround(
                context,
                { position: frame.point((span[0] + span[1]) / 2, face), turns },
                span[1] - span[0],
            );
        const runs = clearRuns(
            1.7,
            size - 1.7,
            doorways.map(({ span }): Vec2 => [span[0] - 0.25, span[1] + 0.25]),
        );
        for (const [start, end] of runs)
            addCrashRail(context, { position: frame.point((start + end) / 2, face), turns }, end - start);
        const [notices, parked] = random.shuffle(runs);
        if (notices && random.chance(0.6))
            addSafetySigns(context, { position: frame.point((notices[0] + notices[1]) / 2, face), turns }, 2);
        if (parked && parked[1] - parked[0] >= 1.8 && random.chance(0.4)) {
            const position = frame.point((parked[0] + parked[1]) / 2, face + toward * 0.45);
            if (random.chance(0.5)) addLaundryCart(context, { position, turns: frame.facingAlong(1) }, 'cage');
            else addCleaningTrolley(context, { position, turns: frame.facingAlong(1) });
        }
    }
};

const serviceCorridor: Archetype = {
    zone: 'service',
    label: 'Service corridor',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        maybeDaylight(context, 0.4, { layout: 'ribbon', walls: 1 });
        const plan = cellularPlan(context, {
            corridorWidth: 2.4,
            roomLength: [3, 5.3],
            corridorAt: 5.4,
            lights: { kind: 'tube', odds: { flickering: 0.15, dead: 0.15 } },
        });
        fitServiceCorridor(context, plan);
        const { random } = context;
        for (const room of plan.rooms) {
            if (!random.chance(0.5)) continue;

            const back = oppositeSide[room.doorSide];
            const kind = random.weighted({ lockers: 3, workshop: 1, shelved: 1.2, drums: 0.8, nothing: 0.6 });
            const length = random.pick([1.4, 1.6, 2]);
            if (kind === 'lockers') {
                const placement = claimAgainstRoomWall(context, room.rect, back, [length, 0.5], 0.6);
                if (placement) addLockerBank(context, placement, length);
                else if (random.chance(0.4)) leaveCleaning(context);
            } else if (kind === 'workshop') {
                const placement = claimAgainstRoomWall(context, room.rect, back, [length, 0.8], 0);
                if (placement) addWorkbench(context, nudged(random, placement, 0.02), length);
            } else if (kind === 'shelved') {
                const placement = claimAgainstRoomWall(context, room.rect, back, [length, 0.55], 0.28);
                if (placement)
                    addShelving(context, nudged(random, placement, 0.02), length, random.pick([1.6, 2, 2.2]));
            } else if (kind === 'drums') {
                const placement = claimAgainstRoomWall(context, room.rect, back, [1.3, 0.8], 0.4);
                if (placement) addServiceDrum(context, nudged(random, placement, 0.05));
            }
            if (random.chance(0.2)) leaveCleaning(context);
        }
    },
};

/** Back-of-house passages: narrow, doubling back, lined with steel doors to stores and changing rooms. */
const warrenPlan: PlanStyle = {
    layouts: { warren: 4, spine: 1, ring: 1 },
    corridorWidth: [1.4, 1.6],
    roomWidth: [2.5, 4.5],
    roomDepth: 4,
    hall: 0.1,
    door: { width: 0.9, height: 2.05 },
    locked: 0.45,
    connecting: 0.12,
    core: { sealed: 2, rooms: 1 },
};

/** Pipes run along the passages under the ceiling, offset to one wall. */
const pipeCorridors = (context: ChunkContext, plan: FloorPlan, avoid?: Rect): void => {
    for (const { rect, axis } of plan.corridors) {
        const length = axis === 'x' ? rect.x1 - rect.x0 : rect.z1 - rect.z0;
        if (length < 4 || (avoid && rectsOverlap(rect, avoid)) || !context.random.chance(0.7)) continue;
        const across = axis === 'x' ? rect.z0 + 0.3 : rect.x0 + 0.3;
        const [from, to]: [Vec2, Vec2] =
            axis === 'x'
                ? [
                      [rect.x0, across],
                      [rect.x1, across],
                  ]
                : [
                      [across, rect.z0],
                      [across, rect.z1],
                  ];
        context.underSoffit(corridorSoffit, () =>
            addCeilingPipe(context, from, to, { drop: 0.22, radius: 0.08, material: 'metalRust' }),
        );
        const shifted = (point: Vec2): Vec2 =>
            axis === 'x' ? [point[0], point[1] + 0.22] : [point[0] + 0.22, point[1]];
        if (context.random.chance(0.5))
            context.underSoffit(corridorSoffit, () =>
                addCeilingPipe(context, shifted(from), shifted(to), {
                    drop: 0.18,
                    radius: 0.045,
                    material: 'metalDark',
                }),
            );
    }
};

/** Lockers along the back wall, a bench, a shower in a tiled corner, or stacked stores. */
const furnishServiceRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const kind = random.weighted({
        lockers: 2,
        stores: 1.4,
        shower: 1,
        cleaning: 1.2,
        workshop: 1.3,
        laundry: 0.9,
        drums: 0.9,
        shelved: 1.2,
        empty: 0.8,
    });
    if (kind === 'empty') return;
    // Nothing stands against a doorway's casing or in the way in.
    const avoid = doorApproaches(room);
    if (kind === 'lockers') {
        const lockers = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.5], 0.5, 0, avoid);
        if (lockers) addLockerBank(context, lockers, 1.6);
        const bench = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.4], 1.4, 0, avoid);
        if (bench) addBenchHere(context, nudged(random, bench, 0.03), 1.6);
        return;
    }
    if (kind === 'cleaning') {
        const { interior } = room;
        for (let attempt = 0; attempt < 6; attempt++) {
            const position: Vec2 = [
                random.range(interior.x0 + 0.6, interior.x1 - 0.6),
                random.range(interior.z0 + 0.6, interior.z1 - 0.6),
            ];
            if (!freeInRoom(room, position, [0.6, 0.6]) || !context.placement.claim(rectAround(position, 0.6)))
                continue;

            if (random.chance(0.5)) addMopBucket(context, anyWay(random, position));
            else addCleaningTrolley(context, anyWay(random, position));
            return;
        }
        return;
    }
    if (kind === 'workshop' || kind === 'shelved') {
        const length = random.pick([1.4, 1.8, 2.2]);
        const [depth, stand] = kind === 'workshop' ? [0.8, 0] : [0.55, 0.28];
        const spot = claimAgainstRoomWall(
            context,
            room.rect,
            back,
            [length, depth],
            stand,
            random.range(-0.6, 0.6),
            avoid,
        );
        if (!spot) return;

        if (kind === 'workshop') addWorkbench(context, nudged(random, spot, 0.02), length);
        else addShelving(context, nudged(random, spot, 0.02), length, random.pick([1.6, 1.9, 2.2]));
        if (random.chance(0.4)) leaveCleaning(context);
        return;
    }
    if (kind === 'laundry' || kind === 'drums') {
        const { interior } = room;
        for (let attempt = 0; attempt < 6; attempt++) {
            const position: Vec2 = [
                random.range(interior.x0 + 0.9, interior.x1 - 0.9),
                random.range(interior.z0 + 0.9, interior.z1 - 0.9),
            ];
            if (!freeInRoom(room, position, [0.9, 0.9]) || !context.placement.claim(rectAround(position, 0.8)))
                continue;

            const placement = { ...anyWay(random, position), pose: askew(random, 0.15) };
            if (kind === 'laundry') addLaundryCart(context, placement);
            else addServiceDrum(context, placement);
            if (random.chance(0.5)) continue;
            return;
        }
        return;
    }
    if (kind === 'shower') {
        const stall = claimAgainstRoomWall(context, room.rect, back, [1.2, 1.4], 0.1, random.range(-1, 1), avoid);
        if (stall) addShowerStall(context, stall);
        return;
    }
    const { interior } = room;
    for (let attempt = 0; attempt < 6; attempt++) {
        const position: Vec2 = [
            random.range(interior.x0 + 0.4, interior.x1 - 0.4),
            random.range(interior.z0 + 0.4, interior.z1 - 0.4),
        ];
        // Loose boxes fall up to 0.7 m beside a stack: keep that far in from the walls.
        if (freeInRoom(room, position, [0.75, 0.75]) && context.placement.claim(rectAround(position, 0.32)))
            addBoxStack(context, anyWay(random, position));
    }
};

/**
 * The service warren behind everything: passages a little over a metre wide branching and doubling back,
 * steel doors on both sides, most of them locked, pipes overhead and the tubes failing.
 */
const serviceWarren: Archetype = {
    zone: 'service',
    label: 'Service warren',
    weight: 3,
    build: (context) => {
        const plan = layFloorPlan(context, warrenPlan);
        buildFloorPlan(context, plan, { leaf: 'metalPaint', casing: 'metalDark', leafOpen: 0.6, fireDoors: 7 });
        dressCore(context, plan, 'metalPaint');
        lowerCorridors(context, plan);
        lightPlan(context, plan, {
            spacing: 3.4,
            odds: { flickering: 0.15, dead: 0.18 },
            budget: 20,
            soffit: true,
            corridor: (point, axis, state) => addTubeLight(context, point, axis, state),
            reach: tubeReach,
            room: (room, state) => addTubeLight(context, roomCentre(room), 'x', state),
            roomOdds: 0.7,
        });
        pipeCorridors(context, plan);
        for (const room of openRooms(plan)) furnishServiceRoom(context, room);
    },
};

/** The plant floor: big rooms off a spine or a ring, for the tanks. */
const plantPlan: PlanStyle = {
    layouts: { spine: 2, ring: 1, warren: 1 },
    corridorWidth: [1.4, 2],
    roomWidth: [4, 7],
    roomDepth: 6.5,
    hall: 0.5,
    door: { width: 1.2, height: 2.2 },
    locked: 0.25,
    connecting: 0.3,
    core: { rooms: 1, sealed: 1 },
};

/** A tank in a plant room, standing clear of its doors. */
const standTank = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    const radius = random.range(0.55, 0.85);
    for (let attempt = 0; attempt < 8; attempt++) {
        const centre: Vec2 = [
            random.range(interior.x0 + radius + 0.3, interior.x1 - radius - 0.3),
            random.range(interior.z0 + radius + 0.3, interior.z1 - radius - 0.3),
        ];
        if (!freeInRoom(room, centre, [radius + 0.6, radius + 0.6])) continue;

        addTank(context, centre, radius, random.range(1.8, context.ceilingHeight - 0.6));
        return;
    }
};

/** What a room of the plant floor is for: tanks, a boiler, a pump pair or an air handling unit against its back wall. */
const equipPlantRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const avoid = doorApproaches(room);
    const kind = random.weighted({ tanks: 2, boiler: 1.2, pumps: 1.3, handler: 1 });
    if (kind === 'tanks') standTank(context, room);
    else if (kind === 'boiler') {
        const spot = claimAgainstRoomWall(context, room.rect, back, [1.8, 1.8], 1.2, 0, avoid);
        if (spot) addBoiler(context, spot, random.range(0.5, 0.65));
    } else if (kind === 'pumps') {
        const spot = claimAgainstRoomWall(context, room.rect, back, [2.8, 0.7], 0.9, 0, avoid);
        if (!spot) return;

        const [x, z] = forwardOf(spot.turns);
        for (const side of [-0.7, 0.7])
            addPumpUnit(context, { ...spot, position: [spot.position[0] - z * side, spot.position[1] + x * side] });
    } else {
        const length = random.pick([2.4, 3]);
        const spot = claimAgainstRoomWall(context, room.rect, back, [length + 0.2, 1.3], 0.65, 0, avoid);
        if (spot) addAirHandler(context, spot, length);
    }
};

/** Tanks, boilers, pumps or air handling in a plant room, and round the walls a bench, shelves of spares or drums. */
const fillPlantRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    equipPlantRoom(context, room);
    const back = backWallOf(room);
    const avoid = doorApproaches(room);
    for (const kind of random.shuffle(['workshop', 'shelved', 'drums'] as const).slice(0, random.integer(0, 2))) {
        const length = random.pick([1.4, 1.8, 2.2]);
        if (kind === 'workshop') {
            const spot = claimAgainstRoomWall(context, room.rect, back, [length, 0.8], 0, 0, avoid);
            if (spot) addWorkbench(context, nudged(random, spot, 0.02), length);
        } else if (kind === 'shelved') {
            const spot = claimAgainstRoomWall(context, room.rect, back, [length, 0.55], 0.28, 0, avoid);
            if (spot) addShelving(context, nudged(random, spot, 0.02), length, random.pick([1.8, 2.2]));
        } else {
            const spot = claimAgainstRoomWall(context, room.rect, back, [1.3, 0.8], 0.4, random.range(-1, 1), avoid);
            if (spot) addServiceDrum(context, nudged(random, spot, 0.05));
        }
    }
};

const fillPlantFloor = (context: ChunkContext, basement: Basement): void => {
    const anchor = unionRect(basement.well, basement.foot);
    const plan = layFloorPlan(context, plantPlan, { entrances: false, anchors: [anchor] });
    buildFloorPlan(context, plan, {
        finish: { lower: 'serviceWall', upper: 'concrete', wainscotHeight: 1.6 },
        caps: true,
        leaf: 'metalPaint',
        casing: 'metalDark',
        leafOpen: 0.7,
    });
    dressCore(context, plan, 'metalPaint');
    lowerCorridors(context, plan);
    lightPlan(context, plan, {
        spacing: 4,
        odds: { flickering: 0.3, dead: 0.25 },
        budget: 9,
        soffit: true,
        corridor: (point, _axis, state) =>
            addBulb(context, [point[0], context.ceilingHeight - 0.5, point[1]], {
                state,
                cableTop: context.ceilingHeight,
            }),
        reach: 0,
        room: (room, state) => addTubeLight(context, roomCentre(room), 'x', state),
    });
    pipeCorridors(context, plan, anchor);
    for (const room of openRooms(plan)) fillPlantRoom(context, room);
};

/**
 * A changing room whose floor has a railed stairwell in it, going down to the plant floor: passages and
 * rooms of tanks under the whole room, lit by bulbs on their cables.
 */
const plantBasement: Archetype = {
    zone: 'service',
    label: 'Plant basement',
    weight: 1.5,
    build: (context) => {
        const basement = addBasement(context, {
            depth: context.ceilingHeight + 0.3,
            wall: 'concrete',
            floor: 'garageConcrete',
            ceiling: 'concrete',
            stair: { width: 1.2, ...stairOf(stairLookFor(context)), guard: stairLookFor(context).guard },
        });
        if (!basement) {
            lockerRoom.build(context);
            return;
        }
        // The stairwell stands in a landing of its own, the changing rooms round it.
        const landing = expandRect(basement.well, 1.5);
        const inside = {
            x0: Math.max(0, landing.x0),
            z0: Math.max(0, landing.z0),
            x1: Math.min(context.size, landing.x1),
            z1: Math.min(context.size, landing.z1),
        };
        changingSuite(context, 'lockers', { lockers: 3, showers: 2, washroom: 1.5, cabins: 1, stores: 1 }, [inside]);
        basement.below(() => fillPlantFloor(context, basement));
    },
};

export const serviceArchetypes = {
    lockerRoom,
    showers,
    serviceCorridor,
    serviceWarren,
    plantBasement,
    ...servicePlaceArchetypes,
} satisfies Record<string, Archetype>;
