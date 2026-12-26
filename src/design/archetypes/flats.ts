import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { leftDoor } from '../../construction/elements/doors';
import { addBulb } from '../../construction/elements/lighting';
import { addPathGuard } from '../../construction/elements/organic';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import {
    buildFloorPlan,
    type FloorPlan,
    hangPlanDoors,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    planWallHalf,
    roomCentre,
} from '../../construction/floorPlan';
import { addFlushLight } from '../../construction/props/grandProps';
import { addBasin, addBathtub, addToilet } from '../../construction/props/guestProps';
import { addRug } from '../../construction/props/homeFurniture';
import {
    addCoatStand,
    addDiningTable,
    addFloorLamp,
    addIronBed,
    addSofa,
    addTelevision,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addKitchenette } from '../../construction/props/officeProps';
import { addShowroomPendant } from '../../construction/props/storeProps';
import { addDoormat, addLetterBoxes, addLiftCage, addPram, letterBox } from '../../construction/props/tenementProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { buildAlong, hollowHouse, housePaints, housePlan, lightPassages, passageCandela } from './flatKit';
import { doorGaps, siteOfPlanRoom, skinWalls, stayFrame } from './hotelStayKit';
import { buildStairHall } from './levels';
import { corridorSoffit, lightPlan, placeHall, roomShape } from './planRecipes';
import { type AxisFrame, axisFrame, gridCenters, nudged, preferredAxis } from './recipes';

/**
 * The stairs of a tenement, climbing round the lattice shaft of its lift. The car has stopped between two floors, with its
 * lamp on.
 */
const closeStair: Archetype = {
    zone: 'flats',
    label: 'The stairs round the lift',
    weight: 0,
    connector: 3,
    build: buildStairHall,
};

/** The well of the back stair: half its width, that of the stair down its walls, and the floor left round it to its hall's own. */
const well = { half: 2.6, stair: 1.15, walk: 1.4 } as const;

/** The house round the back stair: front doors off its hall and its passages, and every one of them shut. */
const stairFootPlan: PlanStyle = { ...housePlan, solid: 0.35 };

/**
 * The back stair, in a hall hardly wider than its own well: it goes down round the lift's shaft further than the house
 * goes up, one lamp to a floor.
 */
const cellarStair: Archetype = {
    zone: 'flats',
    label: 'The stairs under the lift',
    weight: 0,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 18] },
    build: (context) => {
        const { size, random, info } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const hole = rectAround(middle, well.half);
        const stair = { width: well.stair, ...stairOf(stairLookFor(context)) };
        const guard = { style: 'bars', material: 'metalDark' } as const;
        const plan = context.overWayBelow(() => hollowHouse(context, [expandRect(hole, well.walk)], stairFootPlan));
        const { depth, firstWall } = addDescendingShaft(context, hole, {
            fallback: random.pick([6, 9]),
            wall: info.zone.materials.wallLower,
            floor: 'grimeConcrete',
            stair,
        });
        addWellStair(context, hole, { ...stair, guard, from: 0, to: -depth, firstWall });
        addPathGuard(
            context,
            [
                [hole.x0, hole.z0],
                [hole.x1, hole.z0],
                [hole.x1, hole.z1],
                [hole.x0, hole.z1],
            ],
            0,
            { ...guard, closed: true, gaps: [wellStairEntry(hole, firstWall, well.stair)] },
        );
        addLiftCage(context, middle, { from: -depth, to: corridorSoffit, car: random.range(-2.6, -1.4) });
        for (let y = -depth + 2.3; y < -1; y += 3.2) addBulb(context, [hole.x0 + 0.14, y, middle[1]], { candela: 9 });
        lightPassages(context, plan);
        const corner = well.half + well.walk / 2;
        for (const sign of [-1, 1])
            context.underSoffit(corridorSoffit, () =>
                addFlushLight(context, [middle[0] + sign * corner, middle[1] + sign * corner], passageCandela),
            );
        context.addSight(middle, well.half, 'dreadful');
    },
};

/** The homes off a landing: hardly one of their doors opens. */
const landingPlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.6, 1.8],
    roomWidth: [2.6, 3.4],
    roomDepth: 9,
    hall: 0,
    door: { width: 0.95, height: 2.15 },
    locked: 0.9,
    connecting: 0,
};

/** The mats of a landing, one outside each front door. */
const layMats = (context: ChunkContext, plan: FloorPlan, hall: Rect): void => {
    for (const { axis, at, span } of plan.doors) {
        const middle = (span[0] + span[1]) / 2;
        const toward = axis === 'x' ? Math.sign((hall.z0 + hall.z1) / 2 - at) : Math.sign((hall.x0 + hall.x1) / 2 - at);
        const out = at + toward * (planWallHalf + 0.36);
        const position: Vec2 = axis === 'x' ? [middle, out] : [out, middle];
        const onLanding =
            position[0] > hall.x0 && position[0] < hall.x1 && position[1] > hall.z0 && position[1] < hall.z1;
        if (onLanding && context.random.chance(0.8)) addDoormat(context, { position, turns: axis === 'x' ? 0 : 1 });
    }
};

/** The hall behind a front door someone left open: a coat stand, a rug and a lamp. */
const furnishEntry = (context: ChunkContext, room: PlanRoom): void => {
    const { clear, doorSide, avoid } = siteOfPlanRoom(room);
    const frame = stayFrame(clear, doorSide);
    context.mesh.level('floorboards', clear, 0.005);
    addFlushLight(context, roomCentre(room), 13);
    const coats = frame.against(context, 'start', frame.depth * 0.6, [0.6, 0.6], 0.32, avoid);
    if (coats) addCoatStand(context, coats);
    const lamp = frame.against(context, 'back', frame.width / 2, [0.5, 0.5], 0.3, avoid);
    if (lamp) addFloorLamp(context, lamp);
};

/**
 * A long landing of front doors, each with its mat, all shut but one, which stands ajar with its light falling across
 * the tiles.
 */
const landing: Archetype = {
    zone: 'flats',
    label: 'The landing',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const { rect, frame, across } = placeHall(context, [2.5, 3.5], 0);
        const plan = layFloorPlan(context, landingPlan, { halls: [rect] });
        buildFloorPlan(context, plan, { leaf: 'panel', casing: 'doorFrame', leafOpen: 0 });
        lightPlan(context, plan, {
            spacing: 4.5,
            odds: { flickering: 0, dead: 0.2 },
            budget: 3,
            corridor: (point, _axis, state) => {
                if (state !== 'dead') addFlushLight(context, point, passageCandela);
            },
            reach: 0,
        });
        const middle = (across[0] + across[1]) / 2;
        for (const along of gridCenters(size, 8)) {
            const point = frame.point(along, middle);
            if (context.blackoutAt(point) < 0.5) addFlushLight(context, point, passageCandela);
        }
        for (const room of openRooms(plan)) furnishEntry(context, room);
        layMats(context, plan, rect);
        hangPlanDoors(context, plan, () => leftDoor(random, 'panel', { shut: 1, ajar: 5, open: 1 }));
    },
};

/** A flat: a narrow hall, and rooms big enough to live in off it and through one another. */
const homePlan: PlanStyle = {
    layouts: { spine: 1 },
    corridorWidth: [1.2, 1.5],
    roomWidth: [4.6, 7],
    roomDepth: 7.4,
    hall: 0.1,
    door: { width: 0.9, height: 2.1 },
    locked: 0,
    connecting: 0.45,
};

type HomeRoom = 'kitchen' | 'bathroom' | 'sitting' | 'bedroom' | 'empty';

/** What each room of the flat is: the smallest that takes a bath the bathroom, its largest to sit in, then a kitchen, two bedrooms, and the rest bare. */
const roomsOfHome = (plan: FloorPlan): Map<PlanRoom, HomeRoom> => {
    const area = (room: PlanRoom) => roomShape(room).short * roomShape(room).long;
    const bySize = [...openRooms(plan)].sort((a, b) => area(b) - area(a));
    const kinds = new Map<PlanRoom, HomeRoom>();
    const smallest = bySize.findLast((room) => roomShape(room).short > 1.7 && area(room) > 4.5);
    if (smallest) kinds.set(smallest, 'bathroom');
    const order: HomeRoom[] = ['sitting', 'kitchen', 'bedroom', 'bedroom'];
    for (const [index, room] of bySize.filter((each) => each !== smallest).entries())
        kinds.set(room, order[index] ?? 'empty');
    return kinds;
};

/** Stands each of `things` against a wall of `room`, the longest first, wherever there is floor for it. */
const against = (
    context: ChunkContext,
    room: PlanRoom,
    size: Vec2,
    depth: number,
    walls: readonly ('start' | 'end' | 'back')[] = ['back', 'start', 'end'],
): PropPlacement | null => {
    const { clear, doorSide, avoid } = siteOfPlanRoom(room);
    const frame = stayFrame(clear, doorSide);
    for (const wall of walls)
        for (const share of [0.5, 0.28, 0.72]) {
            const length = wall === 'back' ? frame.width : frame.depth;
            const placement = frame.against(context, wall, length * share, size, depth, avoid);
            if (placement) return placement;
        }
    return null;
};

/** Every room of the flat has one or two things in it, and one lamp for three of them. */
const homeRooms = {
    kitchen: (context, room) => {
        context.mesh.level('checkerFloor', room.interior, 0.006);
        const kitchenette = against(context, room, [2.4, 0.64], 0.32);
        if (kitchenette) addKitchenette(context, kitchenette, 2.4);
        const centre = roomCentre(room);
        if (context.placement.claim(rectAround(centre, 0.8, 0.8), { borderMargin: 0.05 }))
            addDiningTable(context, { position: centre, turns: 0 }, { seats: 2, material: 'laminate' });
        addShowroomPendant(context, centre, 1.75, { shade: 'enamelGreen', lit: true, castsLight: true });
    },
    bathroom: (context, room) => {
        context.mesh.level('hexFloor', room.interior, 0.006);
        skinWalls(context, room.interior, 'spaWall', 1.5, doorGaps(room));
        const bath = against(context, room, [1.6, 0.72], 0);
        if (bath) addBathtub(context, bath, 1.6);
        const toilet = against(context, room, [0.45, 0.66], 0, ['start', 'end', 'back']);
        if (toilet) addToilet(context, toilet);
        const basin = against(context, room, [0.55, 0.46], 0, ['end', 'start', 'back']);
        if (basin) addBasin(context, basin);
        addFlushLight(context, roomCentre(room), 5);
    },
    sitting: (context, room) => {
        const sofa = against(context, room, [2, 0.9], 0.45);
        if (sofa) addSofa(context, sofa, 'fabricDark', 2);
        const television = against(context, room, [0.7, 0.5], 0.25, ['start', 'end', 'back']);
        if (television) addTelevision(context, television, true);
        addRug(context, { position: roomCentre(room), turns: roomShape(room).axis === 'x' ? 0 : 1 }, [2.2, 1.5]);
        const lamp = against(context, room, [0.45, 0.45], 0.24, ['end', 'start', 'back']);
        if (lamp) addFloorLamp(context, lamp);
    },
    bedroom: (context, room) => {
        const bed = against(context, room, [1.1, 2.1], 1.05);
        if (bed) addIronBed(context, bed);
        const wardrobe = against(context, room, [1.2, 0.62], 0.31, ['start', 'end', 'back']);
        if (wardrobe) addWardrobe(context, wardrobe);
    },
    empty: () => {},
} satisfies Record<HomeRoom, (context: ChunkContext, room: PlanRoom) => void>;

/**
 * Somebody's flat, from its front door through to its back one: papered hall, kitchen, bathroom, bed. The television is on,
 * the kitchen light is on, and nobody is in.
 */
const throughFlat: Archetype = {
    zone: 'flats',
    label: 'Somebody else’s flat',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const paper = wingRandom(context.info, 'flat paper').pick(['bedroomWallpaperWorn', 'wallpaper'] as const);
        context.standAlone();
        context.finishIn({ floor: 'floorboards', wallLower: paper, wallUpper: paper });
        const plan = layFloorPlan(context, homePlan);
        buildFloorPlan(context, plan, { leaf: 'panel', casing: 'doorFrame', leafOpen: 0 });
        lightPlan(context, plan, {
            spacing: 7,
            odds: { flickering: 0, dead: 0.35 },
            budget: 3,
            corridor: (point, _axis, state) => {
                if (state !== 'dead') addFlushLight(context, point, 6);
            },
            reach: 0,
        });
        for (const [room, kind] of roomsOfHome(plan)) homeRooms[kind](context, room);
        hangPlanDoors(context, plan, () => leftDoor(random, 'panel', { shut: 1, ajar: 2, open: 4 }));
    },
};

/** The entrance passage: how long, how wide, and how many rows of letter boxes go up its wall. */
const entrance = { along: [3, 13], wide: 2.5, rows: 9 } as const;

/** How far across the chunk the entrance runs: as far as it may from the ways in at its ends, so that each turns a corner to it. */
const entranceAt = (context: ChunkContext, frame: AxisFrame): number => {
    const { size, random, info } = context;
    const mouths = [frame.startSide, frame.endSide].flatMap((side) => {
        const { shape } = info.edges[side];
        return shape.kind === 'wall' || shape.kind === 'open' ? [] : [(shape.start + shape.end) / 2];
    });
    const spots = Array.from({ length: Math.round((size - 4 - entrance.wide) * 2) + 1 }, (_, step) => 2 + step / 2);
    const clear = (from: number) => Math.min(3, ...mouths.map((mouth) => Math.abs(mouth - from - entrance.wide / 2)));
    const most = Math.max(...spots.map(clear));
    return random.pick(spots.filter((from) => clear(from) > most - 0.01));
};

/**
 * The entrance: a passage tiled to the shoulder that turns a corner from the front door, and all down one side of it, from
 * the floor to the ceiling, letter boxes. There are more than there can be homes upstairs. A few have their post still in
 * them, and a pram stands across from them.
 */
const letterHall: Archetype = {
    zone: 'flats',
    label: 'The letter boxes',
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        const { random, info } = context;
        const frame = axisFrame(preferredAxis(context));
        const paint = wingRandom(info, 'letter boxes').pick(housePaints);
        context.standAlone();
        const from = entranceAt(context, frame);
        const hall = frame.rect([...entrance.along], [from, from + entrance.wide]);
        const plan = hollowHouse(context, [hall]);
        const bySolid = random
            .shuffle<Side>(frame.acrossSides)
            .sort((a, b) => Number(info.edges[a].shape.kind !== 'wall') - Number(info.edges[b].shape.kind !== 'wall'));
        const [boxes, bare] = bySolid;
        context.underSoffit(corridorSoffit, () => {
            const depth = letterBox.deep;
            buildAlong(context, { plan, hall }, boxes, { depth, off: depth / 2 }, (placement, length) => {
                const columns = Math.floor((length - 0.1) / letterBox.wide);
                addLetterBoxes(context, placement, [columns, entrance.rows], paint);
                context.addSight(placement.position, length / 2, 'sombre');
            });
            buildAlong(
                context,
                { plan, hall },
                bare,
                { depth: 0.6, off: 0.34, least: 4 },
                (placement, _length, isLongest) => {
                    if (isLongest) addPram(context, nudged(random, placement, 0.05));
                },
            );
            const [low, high] = entrance.along;
            for (const along of [low + 2.2, high - 2.2])
                addFlushLight(context, frame.point(along, from + entrance.wide / 2), passageCandela);
        });
        lightPassages(context, plan);
    },
};

export const flatArchetypes = { closeStair, cellarStair, landing, throughFlat, letterHall } satisfies Record<
    string,
    Archetype
>;
