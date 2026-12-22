import type { ChunkContext } from '../../construction/ChunkContext';
import { addPool, bathPoolFinishes } from '../../construction/elements/pool';
import {
    buildFloorPlan,
    type FloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    roomCentre,
} from '../../construction/floorPlan';
import { addFlushLight } from '../../construction/props/grandProps';
import {
    addBucket,
    addHourglass,
    addLogStack,
    addSaltLamp,
    addSaltWall,
    addSaunaThermometer,
    addStoneKiln,
    addTieredBenches,
    addVihta,
    addWoodenTub,
} from '../../construction/props/saunaProps';
import {
    addBench,
    addLounger,
    addPlant,
    addPoolsideTable,
    addSpaStool,
    addTowelStand,
    towelStandSize,
} from '../../construction/props/spaProps';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { againstWall, fitSauna, maybeDaylight } from './bathRecipes';
import {
    backWallOf,
    doorApproaches,
    doorSidesOf,
    type HallPlacement,
    halfMetres,
    placeHall,
    roomShape,
} from './planRecipes';
import { anyWay, axisFrame, claimAgainstRoomWall, claimFreeSpot, gridCenters, nudged, randomTurns } from './recipes';

/** What a house of steam is made of: a hall for resting, and rooms off it for the heat and the wash. */
type SaunaHouse = {
    hall: HallPlacement;
    plan: FloorPlan;
    /** Its open rooms, the biggest first. */
    rooms: PlanRoom[];
};

const floorOf = (room: PlanRoom): number =>
    (room.interior.x1 - room.interior.x0) * (room.interior.z1 - room.interior.z0);

/**
 * Lays a plan of rooms `roomWidth` wide round `hall`, with odds `locked` that a room off it stays shut,
 * and hangs its doors in sauna wood.
 */
const layHouse = (context: ChunkContext, hall: HallPlacement, roomWidth: Vec2, locked: number): SaunaHouse => {
    const plan = layFloorPlan(
        context,
        {
            layouts: { hall: 1 },
            corridorWidth: [1.6, 2],
            roomWidth,
            roomDepth: 5.5,
            hall: 0,
            door: { width: 0.9, height: 2 },
            locked,
            connecting: 0,
        },
        { halls: [hall.rect] },
    );
    buildFloorPlan(context, plan, { leaf: 'sauna', casing: 'saunaBench', leafOpen: 0.5 });
    const rooms = openRooms(plan).sort((first, second) => floorOf(second) - floorOf(first));
    return { hall, plan, rooms };
};

/** The floor of a plan its ways in need: the corridors' mouths and the approach to every doorway. */
const keptClearOf = (plan: FloorPlan): Rect[] => [
    ...plan.corridors.map(({ rect: way }) => expandRect(way, 0.4)),
    ...plan.rooms.flatMap(doorApproaches),
];

/** One bench, stool, towel stand, table or stack of logs at `offset` along the wall of `side`, where it is free. */
const restingPiece = (context: ChunkContext, rect: Rect, side: Side, offset: number, avoid: readonly Rect[]): void => {
    const { random } = context;
    const kind = random.weighted({ bench: 3, stool: 2, stand: 2, table: 1.5, logs: 1 });
    const size = {
        bench: [1.6, 0.5],
        stool: [0.7, 0.5],
        stand: towelStandSize,
        table: [0.7, 0.5],
        logs: [1.4, 0.5],
    } satisfies Record<typeof kind, Vec2>;
    const spot = claimAgainstRoomWall(context, rect, side, size[kind], 0.3, offset, avoid);
    if (!spot) return;

    if (kind === 'bench') addBench(context, nudged(random, spot, 0.05), 1.5);
    else if (kind === 'stool') addSpaStool(context, nudged(random, spot, 0.5));
    else if (kind === 'stand') addTowelStand(context, spot);
    else if (kind === 'table') addPoolsideTable(context, nudged(random, spot, 0.3));
    else addLogStack(context, spot, 1.2);
};

/**
 * Seats and stands along the long walls of a resting hall, where no doorway claims the floor: benches, stools,
 * towel stands and small tables, as many as `crowd` of the spots take.
 */
const furnishRestHall = (
    context: ChunkContext,
    { hall: { frame, along, across, rect }, plan }: SaunaHouse,
    crowd: number,
    onlySide?: Side,
): void => {
    const { random } = context;
    const keptClear = keptClearOf(plan);
    for (const side of onlySide ? [onlySide] : frame.acrossSides) {
        for (let offset = -4.5; offset <= 4.5; offset += 1.8) {
            if (!random.chance(crowd)) continue;

            restingPiece(context, rect, side, offset, keptClear);
        }
    }
    const middle = (across[0] + across[1]) / 2;
    for (const at of gridCenters(along[1] - along[0], 4)) {
        if (random.chance(0.8)) addFlushLight(context, frame.point(along[0] + at, middle), 4);
    }
};

/** A thing hung on or stood against the wall of `room` at `side`, in the middle of it. */
const againstRoom = (
    context: ChunkContext,
    room: PlanRoom,
    side: Side,
    size: Vec2,
    place: (placement: PropPlacement) => void,
    stand = size[1] / 2,
): void => {
    const spot = claimAgainstRoomWall(
        context,
        room.rect,
        side,
        size,
        stand,
        context.random.range(-1, 1),
        doorApproaches(room),
    );
    if (spot) place(spot);
};

/** The hot room's trimmings: switches softening on a wall, an hourglass and a thermometer. */
const trimHeatRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const free = sides.filter((side) => side !== backWallOf(room));
    againstRoom(context, room, random.pick(free), [0.5, 0.2], (placement) => addVihta(context, placement), 0.1);
    againstRoom(
        context,
        room,
        random.pick(free),
        [0.4, 0.3],
        (placement) => addHourglass(context, placement, 1.3),
        0.1,
    );
    againstRoom(
        context,
        room,
        random.pick(free),
        [0.3, 0.2],
        (placement) => addSaunaThermometer(context, placement),
        0.05,
    );
};

/**
 * A Russian banya: down a hall, the predbannik where bathers sit in their sheets between rounds, and off it a
 * steam room of tiered benches under the ceiling with a stove of hot stones and birch switches hung to soften, and a
 * wash room with a wooden tub of cold water to climb into and buckets by it.
 */
const banya: Archetype = {
    zone: 'sauna',
    label: 'Banya',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random } = context;
        const house = layHouse(context, placeHall(context, [4.5, 6]), [4, 5.5], 0.1);
        const [steam, wash, ...others] = house.rooms;
        if (steam) {
            fitSauna(context, steam);
            trimHeatRoom(context, steam);
        }
        if (wash) {
            const middle = roomCentre(wash);
            if (context.placement.claim(rectAround(middle, 0.9)))
                addWoodenTub(context, { position: middle, turns: randomTurns(random) }, random.range(0.7, 0.9));
            for (const side of sides) {
                if (random.chance(0.6))
                    againstRoom(context, wash, side, [0.4, 0.4], (placement) => addBucket(context, placement));
                if (random.chance(0.5))
                    againstRoom(context, wash, side, [0.5, 0.5], (placement) => addSpaStool(context, placement));
            }
            if (random.chance(0.85)) addFlushLight(context, middle, 4);
        }
        for (const room of others) fitSauna(context, room);
        furnishRestHall(context, house, 0.6);
    },
};

/**
 * A salt sauna: a room three or four metres across with walls of rose salt bricks glowing from behind and
 * lamps of rock salt on the floor, off a lounge where loungers lie in the pink warmth.
 */
const saltSauna: Archetype = {
    zone: 'sauna',
    label: 'Salt sauna',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        const house = layHouse(context, placeHall(context, [5, 6]), [3, 4.5], 0.1);
        for (const room of house.rooms.slice(0, 2)) {
            const back = backWallOf(room);
            const doors = doorSidesOf(room);
            const lined = sides.filter((side) => side !== back && !doors.includes(side));
            const walled = random.pick(lined);
            if (walled) {
                const length = Math.min(3.6, roomShape(room).short - 0.6);
                againstRoom(
                    context,
                    room,
                    walled,
                    [length, 0.3],
                    (placement) => addSaltWall(context, placement, length),
                    0.1,
                );
            }
            fitSauna(context, room);
            for (let lamp = 0; lamp < 4; lamp++) {
                const at: Vec2 = [
                    random.range(room.interior.x0 + 0.4, room.interior.x1 - 0.4),
                    random.range(room.interior.z0 + 0.4, room.interior.z1 - 0.4),
                ];
                if (
                    !keptClearOf(house.plan).some((rect) => rectsOverlap(rect, rectAround(at, 0.2))) &&
                    context.placement.claim(rectAround(at, 0.2))
                )
                    addSaltLamp(context, { position: at, turns: 0 });
            }
        }
        for (const side of house.hall.frame.acrossSides) {
            for (let lounger = 0; lounger < random.integer(1, 3); lounger++) {
                const spot = claimAgainstRoomWall(
                    context,
                    house.hall.rect,
                    side,
                    [0.9, 1.7],
                    0.85,
                    random.range(-4, 4),
                    keptClearOf(house.plan),
                );
                if (spot) addLounger(context, spot);
            }
        }
        furnishRestHall(context, house, 0.3);
    },
};

/**
 * A smoke sauna: a log cabin of black timber. A small dressing room with pegs and a bench opens onto the sauna
 * itself, a kiln of stones that has burned all day by its door and tiers of benches against the walls.
 */
const smokeSauna: Archetype = {
    zone: 'sauna',
    label: 'Smoke sauna',
    takesStairs: false,
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        const house = layHouse(context, placeHall(context, [2.5, 3.5]), [4, 5.5], 0.15);
        const [smoke, ...others] = house.rooms;
        if (smoke) {
            const back = backWallOf(smoke);
            const near = random.pick(sides.filter((side) => side !== back && side !== oppositeSide[back]));
            againstRoom(context, smoke, near, [0.8, 0.8], (placement) => addStoneKiln(context, placement), 0.45);
            const benchLength = Math.min(6, roomShape(smoke).long - 0.6);
            for (const side of [back, oppositeSide[near]]) {
                againstRoom(
                    context,
                    smoke,
                    side,
                    [benchLength, 1.22],
                    (placement) => addTieredBenches(context, placement, benchLength),
                    0.62,
                );
            }
            for (let bucket = 0; bucket < 2; bucket++)
                againstRoom(context, smoke, random.pick(sides), [0.25, 0.25], (placement) =>
                    addBucket(context, placement),
                );
            againstRoom(
                context,
                smoke,
                back,
                [0.3, 0.3],
                (placement) => addSaunaThermometer(context, placement, 1.8),
                0.05,
            );
            if (random.chance(0.3)) addFlushLight(context, roomCentre(smoke), 2);
        }
        for (const room of others) fitSauna(context, room);
        furnishRestHall(context, house, 0.5);
    },
};

/**
 * A lakeside sauna: a hall of frosted glass along one wall with the white of a lake behind it and a cold plunge
 * pool let into the floor at the window's foot, benches to cool on, and the steam rooms behind, so that everyone
 * who comes out of the heat walks towards the lake.
 */
const lakeSauna: Archetype = {
    zone: 'sauna',
    label: 'Lakeside sauna',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const walled = sides.filter((side) => context.info.edges[side].shape.kind !== 'open');
        const lake: Side = random.pick(walled.length ? walled : sides);
        const frame = axisFrame(lake === 'n' || lake === 's' ? 'x' : 'z');
        const width = halfMetres(context, [4.5, 5.5]);
        const atStart = lake === frame.acrossSides[0];
        const across: Vec2 = atStart ? [0, width] : [size - width, size];
        const along: Vec2 = [0, size];
        const hall = { frame, along, across, rect: frame.rect(along, across) };
        const panes = maybeDaylight(context, 1, {
            glass: random.pick(['backlitMilk', 'backlitDappled', 'backlitPanes'] as const),
            layout: 'wall',
            sides: [lake],
            walls: 1,
            top: 2.4,
        });
        const house = layHouse(context, hall, [3.5, 5], 0.1);
        const footing: Vec2 = atStart ? [0.5, 2.3] : [size - 2.3, size - 0.5];
        const pool = frame.rect([size / 2 - 2, size / 2 + 2], footing);
        if (panes && context.placement.isFree(pool) && context.clearOfStairs(pool) && context.isClear(pool))
            addPool(context, pool, {
                depth: 1.2,
                copingWidth: 0.3,
                stepsFrom: oppositeSide[lake],
                finish: bathPoolFinishes.cold,
                shape: 'varied',
            });
        for (const room of house.rooms) fitSauna(context, room);
        furnishRestHall(context, house, 0.55, atStart ? frame.acrossSides[1] : frame.acrossSides[0]);
    },
};

/** A cooling terrace: loungers and wooden tubs beside a stack of logs, plants, a bucket by each tub, daylight in squares. */
const coolingTerrace: Archetype = {
    zone: 'sauna',
    label: 'Cooling terrace',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        maybeDaylight(context, 0.9, { glass: 'backlitPaper', layout: 'squares', walls: 2 });
        for (let tub = 0; tub < random.integer(1, 2); tub++) {
            const at = claimFreeSpot(context, random, [1.2, 1.6], { clearance: 0.9 });
            if (at) addWoodenTub(context, anyWay(random, at), random.range(0.7, 0.9));
        }
        for (let lounger = 0; lounger < random.integer(2, 4); lounger++) {
            const at = claimFreeSpot(context, random, [0.4, 1], { clearance: 0.7 });
            if (at) addLounger(context, anyWay(random, at));
        }
        for (const side of random.shuffle([...sides]).slice(0, 2))
            againstWall(context, side, [1.4, 0.5], (placement) => addLogStack(context, placement, 1.2), {
                stand: 0.25,
                offset: random.range(-3, 3),
            });
        for (let thing = 0; thing < 3; thing++) {
            const at = claimFreeSpot(context, random, [0.3, 0.3], { clearance: 0.5 });
            if (!at) continue;
            if (random.chance(0.5)) addPlant(context, { position: at, turns: 0 }, random.range(0.9, 1.5));
            else if (random.chance(0.5)) addSpaStool(context, anyWay(random, at));
            else addBucket(context, anyWay(random, at));
        }
        againstWall(context, random.pick(sides), [0.4, 0.3], (placement) => addHourglass(context, placement, 1.3), {
            stand: 0.1,
            offset: random.range(-3, 3),
        });
        for (const point of [
            [4, 4],
            [12, 12],
        ] as Vec2[])
            if (random.chance(0.7)) addFlushLight(context, point, 3);
    },
};

export const saunaPlaceArchetypes = { banya, saltSauna, smokeSauna, lakeSauna, coolingTerrace } satisfies Record<
    string,
    Archetype
>;
