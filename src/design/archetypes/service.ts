import type { ChunkContext } from '../../construction/ChunkContext';
import { addBasement, type Basement } from '../../construction/elements/basement';
import { addBareBulb, addTubeLight, tubeReach } from '../../construction/elements/lighting';
import {
    buildFloorPlan,
    type FloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addCeilingPipe, addTank } from '../../construction/props/basementProps';
import { addBoxStack } from '../../construction/props/officeProps';
import {
    addChangingCabin,
    addCleaningTrolley,
    addLockerBank,
    addMopBucket,
    addShowerStall,
    addWashstand,
} from '../../construction/props/serviceProps';
import { addBench, addPlant } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectsOverlap, unionRect } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addRoomWallPanel,
    alongRoomWall,
    backWallOf,
    doorApproaches,
    doorSidesOf,
    dressCore,
    freeInRoom,
    lightPlan,
    roomShape,
    roomSides,
} from './planRecipes';
import { anyWay, axisFrame, cellularPlan, claimAgainstRoomWall, nudged } from './recipes';

/** Whatever the cleaners left in a changing room: a mop in its bucket, a trolley, a plant nobody waters. */
const leaveCleaning = (context: ChunkContext): void => {
    const { random, size } = context;
    const kind = random.pick(['mop', 'trolley', 'plant', 'none'] as const);
    if (kind === 'none') return;

    for (let attempt = 0; attempt < 6; attempt++) {
        const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        if (!context.placement.claim(rectAround(position, 0.7))) continue;

        const placement = anyWay(random, position);
        if (kind === 'mop') addMopBucket(context, placement);
        else if (kind === 'trolley') addCleaningTrolley(context, placement);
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
        addBench(context, nudged(context.random, { position: centre, turns: axis === 'x' ? 0 : 1 }, 0.03), length);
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
                addBench(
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
        if (bench) addBench(context, nudged(context.random, bench, 0.03), Math.min(3, long - 1.6));
    }
    const doors = doorSidesOf(room);
    const blank = ends.filter((side) => !doors.includes(side));
    const lockered = long >= 4 ? blank : [];
    for (const side of lockered) wallLockers(side);
    // A mirror goes up only on an end the lockers have left bare.
    const end = blank.find((side) => !lockered.includes(side));
    if (end && context.random.chance(0.5)) addRoomWallPanel(context, room, end, 1.2, [1.1, 2], 'chrome', 'metalDark');
};

/** Shower stalls down one long wall, or both where the room is wide enough, and a drain down the middle. */
const fitShowers = (context: ChunkContext, room: PlanRoom): void => {
    const { short, long, axis } = roomShape(room);
    const { long: longSides } = roomSides(room);
    const stalls = (side: Side) =>
        alongRoomWall(context, room, side, 1.25, [1.2, 1.4], (placement) => addShowerStall(context, placement), 0.1);
    // Both long walls where the room is wide enough; otherwise whichever takes them, the other if one cannot.
    const [first, second] = context.random.shuffle([...longSides]);
    if (stalls(first) === 0 || short >= 3.4) stalls(second);
    const centre = roomCentre(room);
    const drain = axis === 'x' ? rectAround(centre, long / 2 - 0.8, 0.08) : rectAround(centre, 0.08, long / 2 - 0.8);
    context.mesh.level('metalDark', drain, 0.003);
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
        if (bench) addBench(context, nudged(context.random, bench, 0.03), Math.min(3, long - 1.6));
    }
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
    const plan = layFloorPlan(context, changingPlan, { halls });
    buildFloorPlan(context, plan, { leaf: 'metalPaint', casing: 'metalDark', leafOpen: 0.7 });
    dressCore(context, plan, 'metalPaint');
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

const serviceCorridor: Archetype = {
    zone: 'service',
    label: 'Service corridor',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { rooms } = cellularPlan(context, {
            corridorWidth: 2.4,
            roomLength: [3, 5.3],
            lights: { kind: 'tube', odds: { flickering: 0.15, dead: 0.15 } },
        });
        for (const room of rooms) {
            if (!context.random.chance(0.5)) continue;

            const placement = claimAgainstRoomWall(context, room.rect, oppositeSide[room.doorSide], [1.6, 0.5], 0.6);
            if (placement) addLockerBank(context, placement, 1.6);
            else if (context.random.chance(0.4)) leaveCleaning(context);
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
        addCeilingPipe(context, from, to, { drop: 0.22, radius: 0.08, material: 'metalRust' });
        const shifted = (point: Vec2): Vec2 =>
            axis === 'x' ? [point[0], point[1] + 0.22] : [point[0] + 0.22, point[1]];
        if (context.random.chance(0.5))
            addCeilingPipe(context, shifted(from), shifted(to), { drop: 0.18, radius: 0.045, material: 'metalDark' });
    }
};

/** Lockers along the back wall, a bench, a shower in a tiled corner, or stacked stores. */
const furnishServiceRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const kind = random.pick(['lockers', 'lockers', 'stores', 'shower', 'cleaning', 'empty'] as const);
    if (kind === 'empty') return;
    // Nothing stands against a doorway's casing or in the way in.
    const avoid = doorApproaches(room);
    if (kind === 'lockers') {
        const lockers = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.5], 0.5, 0, avoid);
        if (lockers) addLockerBank(context, lockers, 1.6);
        const bench = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.4], 1.4, 0, avoid);
        if (bench) addBench(context, nudged(random, bench, 0.03), 1.6);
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
    if (kind === 'shower') {
        const stall = claimAgainstRoomWall(context, room.rect, back, [1.2, 1.4], 0.1, random.range(-1, 1), avoid);
        if (stall) addShowerStall(context, stall);
        return;
    }
    stackStores(context, room);
};

/** Stacks of archive boxes set down about a store room. */
const stackStores = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    for (let attempt = 0; attempt < 6; attempt++) {
        const position: Vec2 = [
            random.range(interior.x0 + 0.4, interior.x1 - 0.4),
            random.range(interior.z0 + 0.4, interior.z1 - 0.4),
        ];
        // Loose boxes fall up to 0.7 m beside a stack: keep that far in from the walls.
        if (!freeInRoom(room, position, [0.75, 0.75])) continue;
        // A stack with room beside it may have let a box slide off; one in a tight spot stands tidy.
        const loose = context.placement.claim(rectAround(position, 0.72));
        if (loose || context.placement.claim(rectAround(position, 0.32)))
            addBoxStack(context, anyWay(random, position), loose);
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
        lightPlan(context, plan, {
            spacing: 3.4,
            odds: { flickering: 0.15, dead: 0.18 },
            budget: 20,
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

/** Tanks in a plant room, standing clear of its doors. */
const fillPlantRoom = (context: ChunkContext, room: PlanRoom): void => {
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
    lightPlan(context, plan, {
        spacing: 4,
        odds: { flickering: 0.3, dead: 0.25 },
        budget: 9,
        corridor: (point, _axis, state) =>
            addBareBulb(context, [point[0], context.ceilingHeight - 0.5, point[1]], {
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
            stair: { width: 1.2, material: 'concrete', guard: { style: 'railing', material: 'paintYellow' } },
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
} satisfies Record<string, Archetype>;
