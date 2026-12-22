import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addPendant } from '../../construction/elements/lighting';
import { addPool, addRoundPool, bathPoolFinishes, type PoolFinish } from '../../construction/elements/pool';
import { addColumn, addFountain, addSkylight } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    buildFloorPlan,
    type FloorPlan,
    layFloorPlan,
    openRooms,
    type PlanFinish,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
    spaces,
} from '../../construction/floorPlan';
import { addShoeCubbies, addShowerStall } from '../../construction/props/serviceProps';
import {
    addBench,
    addLounger,
    addMassageTable,
    addPlant,
    addPoolsideTable,
    addShowerColumn,
    addSpaStool,
    addTicketDesk,
    addTowelStand,
    addTurnstile,
    towelStandSize,
} from '../../construction/props/spaProps';
import { muralMaterials } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { loungerRow, maybeDaylight, placeAnimal } from './bathRecipes';
import {
    addCeilingGlobe,
    alongRoomWall,
    backWallOf,
    doorSidesOf,
    halfMetres,
    lowerCeilingOver,
    lowerRoomCeiling,
    placeHall,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    type AxisFrame,
    axisFrame,
    claimAgainstRoomWall,
    fixtureState,
    gridCenters,
    nudged,
    preferredAxis,
    randomTurns,
} from './recipes';

/**
 * The thermal halls at a smaller scale: rooms off the great halls, as a real bath house has them. Steam
 * rooms, shower rooms, plunge pools and rest rooms open off a pool hall or down a treatment corridor, and
 * the baths themselves run as a sequence of middling rooms. Small rooms get a ceiling lowered well below
 * the hall's, so they feel like rooms rather than slices of it.
 */

/** Teak doors in stone casings, mostly standing open. */
const bathDoors: PlanFinish = { leaf: 'porthole', casing: 'coping', leafOpen: 0.75 };

const lightOdds = { flickering: 0.08, dead: 0.12 };

/** Whether nothing stands on `rect` yet, no stair climbs through it and no doorway needs it. */
const isOpenFloor = (context: ChunkContext, rect: Rect): boolean =>
    context.placement.isFree(rect) && context.clearOfStairs(rect) && context.isClear(rect);

/** The side of `room` it is entered from: where steps into its pool go. */
const entrySide = (room: PlanRoom): Side => doorSidesOf(room)[0] ?? room.front ?? 'n';

/** A plant in a corner of `room`, if one is free. */
const cornerPlant = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const side = random.pick(roomSides(room).long);
    const reach = roomShape(room).long;
    const placement = claimAgainstRoomWall(context, room.rect, side, [0.7, 0.7], 0.35, random.pick([-1, 1]) * reach);
    if (placement) addPlant(context, { ...placement, turns: randomTurns(random) }, random.range(0.8, 1.6));
};

type BathRoomKind = 'plunge' | 'whirlpool' | 'steam' | 'showers' | 'rest' | 'bare';

/**
 * The floor of `room` a basin may take: in from its walls by `margin`, and kept clear of every doorway by
 * `doorway` more, so the way in stays dry.
 */
const basinFloor = (room: PlanRoom, margin: number, doorway: number): Rect => {
    const doors = new Set(doorSidesOf(room));
    const inset = (side: Side) => margin + (doors.has(side) ? doorway : 0);
    const { interior } = room;
    return {
        x0: interior.x0 + inset('w'),
        z0: interior.z0 + inset('n'),
        x1: interior.x1 - inset('e'),
        z1: interior.z1 - inset('s'),
    };
};

/** A plunge pool filling `room` beyond its doorways, a walk round it. False where it would not fit. */
const plungeRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const { random } = context;
    const floor = basinFloor(room, 0.95, 0.9);
    const [cx, cz] = rectCenter(floor);
    const halfX = Math.min(2.2, (floor.x1 - floor.x0) / 2);
    const halfZ = Math.min(2.2, (floor.z1 - floor.z0) / 2);
    if (halfX < 0.75 || halfZ < 0.75) return false;
    const pool = rectAround([cx, cz], halfX, halfZ);
    if (!isOpenFloor(context, expandRect(pool, 0.3))) return false;
    addPool(context, pool, { depth: random.pick([1.1, 1.3, 1.5]), copingWidth: 0.25, stepsFrom: entrySide(room) });
    return true;
};

/** A round hot tub in `room` beyond its doorways. False where it would not fit. */
const whirlpoolRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const floor = basinFloor(room, 0.6, 0.9);
    const radius = Math.min(1.5, (floor.x1 - floor.x0) / 2 - 0.4, (floor.z1 - floor.z0) / 2 - 0.4);
    if (radius < 0.9) return false;
    const centre = rectCenter(floor);
    if (!isOpenFloor(context, rectAround(centre, radius + 0.4))) return false;
    addRoundPool(context, centre, radius, { depth: 0.9, steps: 1 });
    return true;
};

/** Benches round the walls of a steam room, facing in. */
const steamRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const walls = [back, ...roomSides(room).long.filter((side) => side !== back)];
    for (const side of walls) {
        alongRoomWall(
            context,
            room,
            side,
            2,
            [1.8, 0.6],
            (placement) => {
                if (random.chance(0.2)) addSpaStool(context, nudged(random, placement, 0.6));
                else addBench(context, nudged(random, placement, 0.03), random.range(1.4, 1.8));
            },
            0.35,
        );
    }
};

/** Shower stalls along the back wall, and down a long wall too where the room is wide enough. */
const showerRoom = (context: ChunkContext, room: PlanRoom): void => {
    const back = backWallOf(room);
    const walls: Side[] = [back];
    const { short } = roomShape(room);
    if (short >= 3.8) walls.push(...roomSides(room).long.filter((side) => side !== back));
    for (const side of walls) {
        alongRoomWall(context, room, side, 1.3, [1.2, 1.4], (placement) => addShowerStall(context, placement), 0.1);
    }
};

/** Loungers side by side against the back wall, heads to it, and a plant. */
const restRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    alongRoomWall(
        context,
        room,
        backWallOf(room),
        1.75,
        [0.9, 2.1],
        (placement) => {
            if (random.chance(0.85)) addLounger(context, nudged(random, placement, 0.08));
        },
        1.05,
    );
    cornerPlant(context, room);
    const [corner, ...rest] = random.shuffle([...roomSides(room).long]);
    const kit = claimAgainstRoomWall(
        context,
        room.rect,
        rest[0] ?? corner,
        towelStandSize,
        0.3,
        random.pick([-1, 1]) * 0.8,
    );
    if (!kit) return;

    const roll = random.next();
    if (roll < 0.4) addTowelStand(context, kit);
    else if (roll < 0.7) addPoolsideTable(context, nudged(random, kit, 0.4));
    else addSpaStool(context, nudged(random, kit, 0.6));
};

/** Furnishes a small room off the baths as one of the things a bath house needs, or leaves it bare. */
const furnishBathRoom = (context: ChunkContext, room: PlanRoom, odds: Partial<Record<BathRoomKind, number>>) => {
    const { random } = context;
    const { short, long } = roomShape(room);
    const fits: Partial<Record<BathRoomKind, number>> = { ...odds };
    if (short < 3.2 || long < 4) delete fits.plunge;
    if (short < 3.4) delete fits.whirlpool;
    const kind = random.weighted(fits);
    if (kind === 'plunge' && plungeRoom(context, room)) return;
    if (kind === 'whirlpool' && whirlpoolRoom(context, room)) return;
    if (kind === 'steam') steamRoom(context, room);
    else if (kind === 'showers') showerRoom(context, room);
    else if (kind === 'rest' || kind === 'plunge' || kind === 'whirlpool') restRoom(context, room);
    else if (random.chance(0.4)) cornerPlant(context, room);
};

/** A globe in the middle of each room's ceiling, at `ceiling`; some have gone. */
const lightRooms = (context: ChunkContext, rooms: readonly PlanRoom[], ceiling: number): void => {
    for (const room of rooms) {
        const centre = roomCentre(room);
        if (!context.random.chance(0.9)) continue;
        addCeilingGlobe(context, centre, ceiling, fixtureState(context.random, lightOdds, context.blackoutAt(centre)));
    }
};

/** Rooms off a hall: a few metres across, and nearly all of them reached straight from it. */
const hallRooms: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [2, 2.4],
    roomWidth: [2.8, 5],
    roomDepth: 4.6,
    hall: 0.04,
    door: { width: 1.2, height: 2.4 },
    locked: 0.06,
    connecting: 0.2,
};

/** A mosaic on the edge wall closing the hall's end, where there is one and it is solid. */
const hallMural = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const { random, size, ceilingHeight } = context;
    const ends: Side[] = [];
    if (along[0] <= 0.01) ends.push(frame.startSide);
    if (along[1] >= size - 0.01) ends.push(frame.endSide);
    const side = ends.find((end) => context.info.edges[end].shape.kind === 'wall');
    if (!side || !random.chance(0.6)) return;
    // The end wall runs across the hall, so the hall's span across is its span along that wall.
    const middle = (across[0] + across[1]) / 2;
    const half = Math.min(3.2, (across[1] - across[0]) / 2 - 1);
    if (half < 1.5) return;
    addWallPanel(
        context,
        side,
        [middle - half, middle + half],
        [2.6, Math.min(ceilingHeight - 0.6, 2.6 + half)],
        random.pick(muralMaterials),
        'coping',
    );
};

/** Loungers lengthwise down the hall, beside the pool, where the deck is too narrow to set them across. */
const loungersAlong = (context: ChunkContext, frame: AxisFrame, across: number, along: Vec2): void => {
    const turns = frame.facingAlong(1);
    for (let at = along[0] + 1.2; at <= along[1] - 1.2; at += context.random.range(2.1, 2.8)) {
        const footprint = frame.rect([at - 1, at + 1], [across - 0.45, across + 0.45]);
        if (!context.random.chance(0.75) || !context.placement.claim(footprint)) continue;

        addLounger(context, nudged(context.random, { position: frame.point(at, across), turns }, 0.05, 0.06));
        const table = frame.point(at + 1.1, across);
        if (context.random.chance(0.25) && context.placement.claim(rectAround(table, 0.3)))
            addPoolsideTable(context, { position: table, turns: randomTurns(context.random) });
    }
};

/** The pool down the middle of the hall, with loungers beside it; a fountain where no pool fits. */
const fillPoolHall = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const { random } = context;
    const length = along[1] - along[0];
    const width = across[1] - across[0];
    const poolWidth = Math.min(random.range(3.4, 4.8), width - 4.6);
    const middle: Vec2 = [(along[0] + along[1]) / 2, (across[0] + across[1]) / 2];
    // As long as the hall allows, shortened and shifted off a doorway at either end where one is in the way.
    const longest = length - 2 * random.range(2.3, 3);
    const candidates = [0, 1.5, 3, 4.5].flatMap((trim) => [
        [middle[0] - (longest - trim) / 2, middle[0] + (longest - trim) / 2] as Vec2,
        [middle[0] - longest / 2, middle[0] + longest / 2 - trim] as Vec2,
        [middle[0] - longest / 2 + trim, middle[0] + longest / 2] as Vec2,
    ]);
    const span = candidates.find(
        ([a0, a1]) =>
            a1 - a0 >= 4 &&
            isOpenFloor(
                context,
                expandRect(frame.rect([a0, a1], [middle[1] - poolWidth / 2, middle[1] + poolWidth / 2]), 0.8),
            ),
    );
    if (poolWidth >= 2.4 && span) {
        const poolLength = span[1] - span[0];
        middle[0] = (span[0] + span[1]) / 2;
        const pool = frame.rect(span, [middle[1] - poolWidth / 2, middle[1] + poolWidth / 2]);
        addPool(context, pool, {
            depth: random.range(1.2, 1.6),
            stepsFrom: random.pick([frame.startSide, frame.endSide]),
            laneCount: poolWidth > 4 ? 2 : 0,
        });
        addSkylight(context, expandRect(pool, 0.3), { mullionSpacing: 1.2 });
        const besides = [middle[1] - poolWidth / 2 - 1.25, middle[1] + poolWidth / 2 + 1.25];
        const alongPool: Vec2 = [middle[0] - poolLength / 2, middle[0] + poolLength / 2];
        // Loungers only where a walk of 1.3 m stays clear behind them, along the doors of the rooms: set
        // across, feet to the water, past a walk along its edge, where the deck is deep enough; else lengthwise.
        const sidesOfPool = ([-1, 1] as const).filter((sign, index) => {
            const at = besides[index];
            return Math.min(at - across[0], across[1] - at) >= 0.45 + 1.3;
        });
        for (const sign of random.chance(0.5) ? sidesOfPool : sidesOfPool.slice(0, 1)) {
            const edge = middle[1] + (sign * poolWidth) / 2;
            const wall = sign < 0 ? across[0] : across[1];
            const crosswise = edge + sign * 1.75;
            if (Math.abs(wall - crosswise) >= 1 + 1.3)
                loungerRow(context, frame, crosswise, sign < 0 ? 1 : -1, alongPool);
            else loungersAlong(context, frame, besides[sign < 0 ? 0 : 1], alongPool);
        }
        for (const at of gridCenters(length, 4)) {
            for (const side of besides) {
                if (random.chance(0.55))
                    addPendant(context, frame.point(along[0] + at, side), context.ceilingHeight - 2.3);
            }
        }
        return;
    }
    const radius = Math.min(2.2, width / 2 - 2.4, length / 2 - 2.4);
    const centre = frame.point(middle[0], middle[1]);
    if (radius >= 1.2 && isOpenFloor(context, rectAround(centre, radius + 1))) {
        addFountain(context, centre, radius);
        addSkylight(context, rectAround(centre, radius + 0.6), { mullionSpacing: 1.1 });
    }
    for (const at of gridCenters(length, 4))
        if (random.chance(0.6)) addPendant(context, frame.point(along[0] + at, middle[1]), context.ceilingHeight - 2.3);
};

/**
 * A tall pool hall down part of the chunk, with a band of small rooms on one side or both, and sometimes
 * across one end: steam rooms, showers, plunge pools and rest rooms, each with a low ceiling of its own.
 */
const poolHall: Archetype = {
    zone: 'spa',
    label: 'Pool hall with side rooms',
    weight: 3.5,
    build: (context) => {
        const { frame, along, across, rect } = placeHall(context, [7.5, 10.5]);
        const plan = layFloorPlan(context, hallRooms, { halls: [rect] });
        buildFloorPlan(context, plan, bathDoors);
        const ceiling = halfMetres(context, [3.2, 3.8]);
        const rooms = openRooms(plan);
        for (const room of rooms) lowerRoomCeiling(context, room, ceiling);
        fillPoolHall(context, frame, along, across);
        hallMural(context, frame, along, across);
        for (const room of rooms)
            furnishBathRoom(context, room, { steam: 2, showers: 2, plunge: 2, whirlpool: 1, rest: 2, bare: 0.5 });
        lightRooms(context, rooms, ceiling);
    },
};

/** A corridor of small treatment rooms, round a court of light now and then. */
const treatmentPlan: PlanStyle = {
    layouts: { spine: 3, ring: 2 },
    corridorWidth: [2.2, 2.8],
    roomWidth: [2.8, 4.4],
    roomDepth: 4.4,
    hall: 0.08,
    door: { width: 1.05, height: 2.25 },
    locked: 0.1,
    connecting: 0.12,
    core: { lightwell: 2, rooms: 1 },
};

/**
 * The treatment wing: a low corridor with small rooms either side, behind teak doors. Showers, steam
 * cabins, a tub, a couch to rest on; the whole wing under a ceiling half the height of the halls.
 */
const treatmentWing: Archetype = {
    zone: 'spa',
    label: 'Treatment rooms',
    takesStairs: false,
    weight: 2.5,
    build: (context) => {
        const { random } = context;
        const plan = layFloorPlan(context, treatmentPlan);
        buildFloorPlan(context, plan, bathDoors);
        const ceiling = 3.5;
        lowerCeilingOver(context, plan, (space) => space !== spaces.lightwell, ceiling);
        if (plan.core?.kind === 'lightwell') dressLightwell(context, plan.core.rect);
        for (const room of openRooms(plan))
            furnishBathRoom(context, room, { steam: 2, showers: 2.5, whirlpool: 1.5, plunge: 1, rest: 3, bare: 0.8 });
        lightRooms(context, openRooms(plan), ceiling);
        lightCorridors(context, plan, ceiling);
        for (const alcove of plan.alcoves) {
            const centre = rectCenter(alcove);
            if (random.chance(0.5) && context.placement.claim(rectAround(centre, 0.3)))
                addPlant(context, { position: centre, turns: randomTurns(random) }, random.range(0.8, 1.4));
        }
    },
};

/** A court of light behind glass: a tree in a bed of gravel under the sky, which nobody can reach. */
const dressLightwell = (context: ChunkContext, core: Rect): void => {
    const court = expandRect(core, -0.04);
    context.mesh.level('gravel', court, 0.01);
    addSkylight(context, court, { shaftHeight: 3, mullionSpacing: 1.6 });
    addPlant(context, { position: rectCenter(court), turns: 0 }, 2.8);
};

/** Globes down the corridors, about four metres apart, under a ceiling at `ceiling`. */
const lightCorridors = (context: ChunkContext, plan: FloorPlan, ceiling: number): void => {
    const { random } = context;
    for (const { rect, axis } of plan.corridors) {
        const [a0, a1] = axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const across = axis === 'x' ? (rect.z0 + rect.z1) / 2 : (rect.x0 + rect.x1) / 2;
        for (let along = a0 + 2; along < a1 - 1; along += 4) {
            const point: Vec2 = axis === 'x' ? [along, across] : [across, along];
            if (plan.grid.spaceAt(point) !== spaces.corridor) continue;
            addCeilingGlobe(context, point, ceiling, fixtureState(random, lightOdds, context.blackoutAt(point)));
        }
    }
};

/** Bath rooms a few strides across, opening one into the next through tall doorways lined up in a row. */
const suitePlan: PlanStyle = {
    layouts: { spine: 2, hall: 1 },
    corridorWidth: [2.4, 3],
    roomWidth: [5, 8],
    roomDepth: 7,
    hall: 0.75,
    door: { width: 1.8, height: 3 },
    locked: 0,
    connecting: 0.8,
    alignConnecting: true,
};

/** A round pool stepping down in rings, under a skylight. False where it would not fit. */
const roundBath = (context: ChunkContext, room: PlanRoom, finish?: Partial<PoolFinish>): boolean => {
    const floor = basinFloor(room, 1.1, 0.8);
    const radius = Math.min(2.4, (floor.x1 - floor.x0) / 2 - 0.4, (floor.z1 - floor.z0) / 2 - 0.4);
    const middle = rectCenter(floor);
    if (radius < 1.3 || !isOpenFloor(context, rectAround(middle, radius + 0.4))) return false;
    addRoundPool(context, middle, radius, { depth: context.random.range(1, 1.4), finish });
    addSkylight(context, rectAround(middle, radius * 0.7), { mullionSpacing: 1 });
    return true;
};

/** A fountain in its basin, away from the doorways. False where it would not fit. */
const fountainBath = (context: ChunkContext, room: PlanRoom): boolean => {
    const floor = basinFloor(room, 1, 0.8);
    const radius = Math.min(1.8, (floor.x1 - floor.x0) / 2 - 0.6, (floor.z1 - floor.z0) / 2 - 0.6);
    const middle = rectCenter(floor);
    if (radius < 1.1 || !isOpenFloor(context, rectAround(middle, radius + 0.6))) return false;
    addFountain(context, middle, radius);
    return true;
};

/** A pair of square plunge tubs side by side down the room's length. False where neither fits. */
const plungeTubs = (context: ChunkContext, room: PlanRoom, finish?: Partial<PoolFinish>): boolean => {
    const floor = basinFloor(room, 0.9, 0.8);
    const { axis } = roomShape(room);
    const centre = rectCenter(floor);
    const offset = Math.min(1.6, (axis === 'x' ? floor.x1 - floor.x0 : floor.z1 - floor.z0) / 4);
    let placed = false;
    for (const sign of [-1, 1]) {
        const at: Vec2 = axis === 'x' ? [centre[0] + sign * offset, centre[1]] : [centre[0], centre[1] + sign * offset];
        const tub = rectAround(at, 0.8);
        if (!isOpenFloor(context, expandRect(tub, 0.4))) continue;
        addPool(context, tub, { depth: 1.2, copingWidth: 0.25, stepsFrom: entrySide(room), finish });
        placed = true;
    }
    return placed;
};

/** Four columns standing in from the corners of a square-ish room. */
const cornerColumns = (context: ChunkContext, room: PlanRoom): void => {
    const { interior } = room;
    for (const x of [interior.x0 + 1.3, interior.x1 - 1.3]) {
        for (const z of [interior.z0 + 1.3, interior.z1 - 1.3]) {
            const at: Vec2 = [x, z];
            if (!isOpenFloor(context, rectAround(at, 0.6))) continue;
            context.placement.reserve(rectAround(at, 0.6));
            addColumn(context, at, { style: 'round', radius: 0.32 });
        }
    }
};

/** A square pool filling the room beyond its doorways, under a skylight. */
const squareBath = (context: ChunkContext, room: PlanRoom, finish?: Partial<PoolFinish>): void => {
    const floor = basinFloor(room, 1.3, 0.8);
    const halfX = Math.min(3, (floor.x1 - floor.x0) / 2);
    const halfZ = Math.min(3, (floor.z1 - floor.z0) / 2);
    const pool = rectAround(rectCenter(floor), halfX, halfZ);
    if (halfX < 0.9 || halfZ < 0.9 || !isOpenFloor(context, expandRect(pool, 0.4))) return;
    addPool(context, pool, {
        depth: context.random.range(1.1, 1.5),
        copingWidth: 0.3,
        stepsFrom: entrySide(room),
        finish,
    });
    addSkylight(context, expandRect(pool, 0.2), { mullionSpacing: 1.2 });
};

/** A bath in a suite room: a square pool, a round one, a fountain or a pair of plunge tubs; a pool failing those. */
const fillSuiteRoom = (context: ChunkContext, room: PlanRoom, finish?: Partial<PoolFinish>): void => {
    const kind = context.random.weighted({ pool: 3, round: 2, fountain: 1, tubs: 1.5, columns: 1 });
    if (kind === 'round' && roundBath(context, room, finish)) return;
    if (kind === 'fountain' && fountainBath(context, room)) return;
    if (kind === 'tubs' && plungeTubs(context, room, finish)) return;
    if (kind === 'columns' && roomShape(room).short >= 5.6) cornerColumns(context, room);
    squareBath(context, room, finish);
};

/** Benches against a room's walls where the floor is free, facing in. */
const benchesRound = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    for (const side of random.shuffle([...sides]).slice(0, 2)) {
        const placement = claimAgainstRoomWall(context, room.rect, side, [1.9, 0.6], 0.35);
        if (!placement || !random.chance(0.7)) continue;

        if (random.chance(0.2)) addTowelStand(context, nudged(random, placement, 0.04));
        else addBench(context, nudged(random, placement, 0.04), random.range(1.5, 1.9));
    }
};

/**
 * A suite of baths, each in a room of its own a few strides across, one opening into the next through tall
 * doorways in a line: warm, hot, cold, as the old baths went. Low passages join them to the halls.
 */
const bathSuite: Archetype = {
    zone: 'spa',
    label: 'Bath suite',
    weight: 2.5,
    build: (context) => {
        const plan = layFloorPlan(context, suitePlan);
        buildFloorPlan(context, plan, { casing: 'coping' });
        if (!context.stairwells.length) lowerCeilingOver(context, plan, (space) => space === spaces.corridor, 3.6);
        for (const room of openRooms(plan)) {
            const { short } = roomShape(room);
            if (short < 4) {
                lowerRoomCeiling(context, room, 3.6);
                furnishBathRoom(context, room, { showers: 2, steam: 1.5, rest: 1 });
                lightRooms(context, [room], 3.6);
                continue;
            }
            fillSuiteRoom(context, room);
            benchesRound(context, room);
            const state = fixtureState(context.random, lightOdds, context.blackoutAt(roomCentre(room)));
            if (state !== 'dead') {
                const [cx, cz] = roomCentre(room);
                const { interior } = room;
                const inset = 1.2;
                for (const corner of [
                    [interior.x0 + inset, interior.z0 + inset],
                    [interior.x1 - inset, interior.z1 - inset],
                ] as Vec2[])
                    if (context.random.chance(0.8)) addPendant(context, corner, context.ceilingHeight - 2.4);
                if (context.random.chance(0.3)) addPendant(context, [cx, cz], context.ceilingHeight - 2.6);
            }
        }
        lightCorridors(context, plan, context.stairwells.length ? context.ceilingHeight : 3.6);
    },
};

/** A low plan of rooms off a hall, doors a body wide: the reception's changing rooms. */
const receptionRooms: PlanStyle = { ...hallRooms, roomWidth: [2.8, 4.2], locked: 0.05 };

/** A turnstile pair and a ticket desk across a hall, a walk left at either end, shoe cubbies on the end wall. */
const fitReception = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const { random } = context;
    const middle = (across[0] + across[1]) / 2;
    const at = along[0] + (along[1] - along[0]) * 0.35;
    const turns = frame.facingAlong(1);
    for (const offset of [-0.55, 0.55]) {
        const position = frame.point(at, middle + offset);
        if (context.placement.claim(rectAround(position, 0.7))) addTurnstile(context, { position, turns });
    }
    const desk = frame.point(at, across[0] + 1.9);
    if (context.placement.claim(frame.rect([at - 0.5, at + 0.5], [across[0] + 0.7, across[0] + 3.1])))
        addTicketDesk(context, { position: desk, turns: frame.axis === 'x' ? 1 : 0 }, 2.4);
    const end = frame.point(along[0] + 0.4, middle);
    if (context.placement.claim(rectAround(end, 0.4, 0.9))) addShoeCubbies(context, { position: end, turns }, 1.6);
    for (const side of [across[0] + 0.8, across[1] - 0.8])
        if (random.chance(0.6) && context.placement.claim(rectAround(frame.point(along[1] - 1.2, side), 0.4)))
            addPlant(context, { position: frame.point(along[1] - 1.2, side), turns: 0 }, random.range(1, 1.7));
};

/**
 * The way into the baths: a hall with turnstiles, a desk of wristbands on pegs and a wall of shoe cubbies,
 * changing rooms and showers off it, and a wide window of frosted glass.
 */
const reception: Archetype = {
    zone: 'spa',
    label: 'Spa reception',
    weight: 2,
    build: (context) => {
        maybeDaylight(context, 0.7, { layout: 'ribbon' });
        const { frame, along, across, rect } = placeHall(context, [6.5, 9]);
        const plan = layFloorPlan(context, receptionRooms, { halls: [rect] });
        buildFloorPlan(context, plan, bathDoors);
        const ceiling = halfMetres(context, [3.2, 3.6]);
        const rooms = openRooms(plan);
        for (const room of rooms) lowerRoomCeiling(context, room, ceiling);
        fitReception(context, frame, along, across);
        for (const room of rooms) furnishBathRoom(context, room, { showers: 2, rest: 2, steam: 1, bare: 0.8 });
        lightRooms(context, rooms, ceiling);
        for (const at of gridCenters(along[1] - along[0], 4))
            if (
                context.random.chance(0.6) &&
                !context.lampsOffAt(frame.point(along[0] + at, (across[0] + across[1]) / 2))
            )
                addPendant(
                    context,
                    frame.point(along[0] + at, (across[0] + across[1]) / 2),
                    context.ceilingHeight - 2.4,
                );
    },
};

/** Rooms of a Roman suite: pools with hexagonal tile and marble columns, one warm room into the next. */
const romanSuite: Archetype = {
    zone: 'spa',
    label: 'Roman suite',
    weight: 2,
    build: (context) => {
        maybeDaylight(context, 0.5, { glass: 'backlitPanesWarm', layout: 'tall' });
        const plan = layFloorPlan(context, suitePlan);
        buildFloorPlan(context, plan, { casing: 'marbleWhite' });
        if (!context.stairwells.length) lowerCeilingOver(context, plan, (space) => space === spaces.corridor, 3.6);
        for (const room of openRooms(plan)) {
            const { short } = roomShape(room);
            if (short < 4) {
                lowerRoomCeiling(context, room, 3.6);
                furnishBathRoom(context, room, { showers: 1, rest: 2, steam: 2 });
                lightRooms(context, [room], 3.6);
                continue;
            }
            fillSuiteRoom(context, room, bathPoolFinishes.roman);
            cornerColumns(context, room);
            benchesRound(context, room);
        }
        lightCorridors(context, plan, context.stairwells.length ? context.ceilingHeight : 3.6);
    },
};

/** A suite of cold rooms: deep blue tubs one to a room, a shower post and a bench, the light the colour of ice. */
const coldSuite: Archetype = {
    zone: 'spa',
    label: 'Cold rooms',
    weight: 1.4,
    build: (context) => {
        const plan = layFloorPlan(context, suitePlan);
        buildFloorPlan(context, plan, { casing: 'coping' });
        if (!context.stairwells.length) lowerCeilingOver(context, plan, (space) => space === spaces.corridor, 3.4);
        for (const room of openRooms(plan)) {
            const { short } = roomShape(room);
            if (short < 4) {
                lowerRoomCeiling(context, room, 3.4);
                furnishBathRoom(context, room, { showers: 3, rest: 1 });
                lightRooms(context, [room], 3.4);
                continue;
            }
            if (!plungeTubs(context, room, bathPoolFinishes.cold)) squareBath(context, room, bathPoolFinishes.cold);
            const post = rectCenter(basinFloor(room, 0.5, 0.8));
            if (context.placement.claim(rectAround([post[0] - 2.2, post[1] - 2.2], 0.4)))
                addShowerColumn(context, { position: [post[0] - 2.2, post[1] - 2.2], turns: 0 });
            benchesRound(context, room);
        }
        lightCorridors(context, plan, context.stairwells.length ? context.ceilingHeight : 3.4);
    },
};

/**
 * A long gallery to lie in after the water: loungers down both walls under a laylight, a massage table in an
 * alcove, plants, towels, hourglass-quiet.
 */
const restGallery: Archetype = {
    zone: 'spa',
    label: 'Rest gallery',
    weight: 1.6,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        addBacklitCeiling(context, frame.rect([1.5, size - 1.5], [middle - 2, middle + 2]), ceilingHeight, {
            glass: random.pick(['backlitLaylight', 'backlitMilk'] as const),
        });
        for (const sign of [-1, 1] as const)
            loungerRow(context, frame, middle + sign * 3.8, sign === 1 ? -1 : 1, [2.4, size - 2.4]);
        if (random.chance(0.4)) placeAnimal(context, frame.point(size - 2, middle + random.pick([-6.5, 6.5])));
        for (const sign of [-1, 1] as const) {
            const table = frame.point(random.range(4, size - 4), middle + sign * 6.6);
            if (random.chance(0.7) && context.placement.claim(rectAround(table, 0.7, 1.2)))
                addMassageTable(context, { position: table, turns: frame.facingAlong(1) });
        }
        for (const along of gridCenters(size, 5.3))
            if (random.chance(0.6) && context.placement.claim(rectAround(frame.point(along, middle), 0.4)))
                addPlant(context, { position: frame.point(along, middle), turns: 0 }, random.range(1, 1.8));
    },
};

export const spaSuiteArchetypes = {
    poolHall,
    treatmentWing,
    bathSuite,
    reception,
    romanSuite,
    coldSuite,
    restGallery,
} satisfies Record<string, Archetype>;
