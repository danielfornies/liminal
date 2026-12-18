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
import { addCleaningTrolley, addLockerBank, addMopBucket, addShowerStall } from '../../construction/props/serviceProps';
import { addBench, addPlant } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectsOverlap, unionRect } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide } from '../../types/world';
import type { Archetype } from './archetype';
import { backWallOf, dressCore, freeInRoom, lightPlan } from './planRecipes';
import {
    type AxisFrame,
    alongWall,
    anyWay,
    axisFrame,
    type CeilingLightOptions,
    ceilingLightGrid,
    cellularPlan,
    claimAgainstRoomWall,
    fixtureState,
    gridCenters,
    nudged,
    preferredAxis,
    solidSides,
} from './recipes';

const tubeLights = (axis: AxisFrame['axis']): CeilingLightOptions => ({
    kind: 'tube',
    spacing: 4,
    axis,
    odds: { flickering: 0.12, dead: 0.1 },
});

/**
 * A pair of locker banks back to back down the room, split by a walkway, with benches either side; each
 * half only where nothing stands yet, such as a stair.
 */
const lockerIsland = (context: ChunkContext, frame: AxisFrame, across: number): void => {
    const { size } = context;
    for (const [start, end] of [
        [2.6, size / 2 - 0.8],
        [size / 2 + 0.8, size - 2.6],
    ]) {
        const along = (start + end) / 2;
        const length = end - start;
        const island = frame.rect([start, end], [across - 0.5, across + 0.5]);
        if (!context.placement.isFree(island, { ignoreDoorways: true })) continue;
        context.placement.reserve(island);
        addLockerBank(context, { position: frame.point(along, across + 0.5), turns: frame.facingAcross(1) }, length);
        addLockerBank(context, { position: frame.point(along, across - 0.5), turns: frame.facingAcross(-1) }, length);
        for (const sign of [-1, 1]) {
            const benchAcross = across + sign * 1.5;
            const footprint = frame.rect(
                [along - length / 2 + 0.3, along + length / 2 - 0.3],
                [benchAcross - 0.3, benchAcross + 0.3],
            );
            if (context.placement.claim(footprint)) {
                addBench(
                    context,
                    nudged(
                        context.random,
                        { position: frame.point(along, benchAcross), turns: frame.facingAcross(1) },
                        0.03,
                        0.1,
                    ),
                    length - 0.6,
                );
            }
        }
    }
};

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

const lockerRoom: Archetype = {
    zone: 'service',
    label: 'Locker room',
    weight: 3,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        lockerIsland(context, frame, context.size / 2);
        for (const side of solidSides(context)) {
            alongWall(
                context,
                side,
                1.6,
                [1.6, 0.5],
                (position, turns) => addLockerBank(context, { position, turns }, 1.6),
                0.5,
            );
        }
        leaveCleaning(context);
        ceilingLightGrid(context, tubeLights(frame.axis));
    },
};

const showers: Archetype = {
    zone: 'service',
    label: 'Showers',
    weight: 2,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        const walls = solidSides(context);
        for (const side of walls.length ? walls : frame.acrossSides) {
            alongWall(
                context,
                side,
                1.25,
                [1.2, 1.4],
                (position, turns) => addShowerStall(context, { position, turns }),
                0.1,
            );
        }
        const middle = context.size / 2;
        const drain = frame.rect([1.5, context.size - 1.5], [middle - 0.08, middle + 0.08]);
        context.mesh.level('metalDark', drain, 0.003);
        if (context.random.chance(0.5)) leaveCleaning(context);
        ceilingLightGrid(context, tubeLights(frame.axis));
    },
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
    if (kind === 'lockers') {
        const lockers = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.5], 0.5);
        if (lockers) addLockerBank(context, lockers, 1.6);
        const bench = claimAgainstRoomWall(context, room.rect, back, [1.6, 0.4], 1.4);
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
        const stall = claimAgainstRoomWall(context, room.rect, back, [1.2, 1.4], 0.1, random.range(-1, 1));
        if (stall) addShowerStall(context, stall);
        return;
    }
    const { interior } = room;
    for (let attempt = 0; attempt < 6; attempt++) {
        const position: Vec2 = [
            random.range(interior.x0 + 0.4, interior.x1 - 0.4),
            random.range(interior.z0 + 0.4, interior.z1 - 0.4),
        ];
        if (freeInRoom(room, position, [0.3, 0.3]) && context.placement.claim(rectAround(position, 0.32)))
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
        const frame = axisFrame(preferredAxis(context));
        for (const side of solidSides(context)) {
            alongWall(
                context,
                side,
                1.6,
                [1.6, 0.5],
                (position, turns) => addLockerBank(context, { position, turns }, 1.6),
                0.5,
            );
        }
        const clear = expandRect(basement.well, 0.7);
        let lights = 0;
        for (const x of gridCenters(context.size, 4)) {
            for (const z of gridCenters(context.size, 4)) {
                if (rectsOverlap(clear, rectAround([x, z], 0.7))) continue;
                const state =
                    lights >= 10
                        ? 'dead'
                        : fixtureState(context.random, { flickering: 0.12, dead: 0.15 }, context.blackoutAt([x, z]));
                addTubeLight(context, [x, z], frame.axis, state);
                if (state !== 'dead') lights++;
            }
        }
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
