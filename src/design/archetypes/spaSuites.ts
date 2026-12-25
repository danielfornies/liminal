import type { ChunkContext } from '../../construction/ChunkContext';
import { addPendant } from '../../construction/elements/lighting';
import { addPool, addRoundPool } from '../../construction/elements/pool';
import { addFountain, addSkylight } from '../../construction/elements/structure';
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
    addSpaStool,
    addTicketDesk,
    addTowelStand,
    addTurnstile,
    towelStandSize,
} from '../../construction/props/spaProps';
import { muralMaterials } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side } from '../../types/world';
import type { Archetype } from './archetype';
import { isOpenFloor, loungerRow, maybeDaylight } from './bathRecipes';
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
    claimAgainstRoomWall,
    fixtureState,
    footprintOf,
    gridCenters,
    nudged,
    randomTurns,
    twinsIn,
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
 * The treatment wing: a low corridor with small rooms either side, behind teak doors, and in the middle of each
 * the same couch under the same lamp, made up and waiting. The whole wing is under a ceiling half the height of
 * the halls.
 */
const treatmentWing: Archetype = {
    zone: 'spa',
    label: 'Treatment rooms',
    takesStairs: false,
    weight: 1.4,
    build: (context) => {
        context.standAlone();
        const plan = layFloorPlan(context, treatmentPlan);
        buildFloorPlan(context, plan, bathDoors);
        const ceiling = 3.5;
        lowerCeilingOver(context, plan, (space) => space !== spaces.lightwell, ceiling);
        if (plan.core?.kind === 'lightwell') dressLightwell(context, plan.core.rect);
        const alike = twinsIn(context);
        for (const room of openRooms(plan)) {
            const position = rectCenter(room.interior);
            const turns = roomShape(room).axis === 'x' ? 1 : 0;
            if (context.placement.claim(footprintOf({ position, turns }, [0.8, 2.1])))
                alike(() => addMassageTable(context, { position, turns }));
        }
        lightRooms(context, openRooms(plan), ceiling);
        lightCorridors(context, plan, ceiling);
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
    // Past the turnstiles, so whoever comes through them is at the desk.
    const beyond = at + 1.4;
    const desk = frame.point(beyond, across[0] + 1.9);
    if (context.placement.claim(frame.rect([beyond - 0.5, beyond + 0.5], [across[0] + 0.7, across[0] + 3.1])))
        addTicketDesk(context, { position: desk, turns: frame.axis === 'x' ? 1 : 0 }, 2.4);
    const end = frame.point(along[0] + 0.4, middle);
    if (context.placement.claim(rectAround(end, 0.4, 0.9), { borderMargin: 0 }))
        addShoeCubbies(context, { position: end, turns }, 1.6);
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
    weight: 1.4,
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

export const spaSuiteArchetypes = {
    poolHall,
    treatmentWing,
    reception,
} satisfies Record<string, Archetype>;
