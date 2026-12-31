import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addTubeLight } from '../../construction/elements/lighting';
import { addNightGlass } from '../../construction/elements/nightGlass';
import { addSunkenFloor } from '../../construction/elements/platforms';
import {
    buildFloorPlan,
    type FloorPlan,
    hangPlanDoors,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addArmchair, addFlushLight, addGiltChair, addLampTable } from '../../construction/props/grandProps';
import { addBasin, addBathtub, addDustSheet, addToilet, addToiletStall } from '../../construction/props/guestProps';
import {
    addBookcase,
    addDiningTable,
    addFloorLamp,
    addIronBed,
    addSofa,
    addSuitcases,
    addTelevision,
} from '../../construction/props/homeProps';
import { addKitchenette } from '../../construction/props/officeProps';
import { addBarCounter, addBunkBed, addGrandPiano } from '../../construction/props/salonProps';
import { addLockerBank, addShowerStall, addWashstand } from '../../construction/props/serviceProps';
import { middleOfSpan } from '../../shared/math';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { facingInto, pointOnSide } from './cityRecipes';
import { corridorOfRooms, stageCorridor, stagePlan } from './hotelHorrorKit';
import { addHotelLamp, bathLookOf, numberPlanDoors, numberRooms, starLookOf, starRandom } from './hotelStarKit';
import {
    againstAnyWall,
    clearFloorOf,
    doorGaps,
    doorwayApproach,
    furnishStay,
    guestRoomLook,
    layRunners,
    type StaySite,
    siteOfFlatRoom,
    siteOfPlanRoom,
    skinWalls,
    stayFrame,
    tileBathroom,
} from './hotelStayKit';
import { alongRoomWall, freeInRoom, lightPlan, lowerCorridors, roomShape, roomSides } from './planRecipes';
import {
    anyWay,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
    fixtureState,
    gridCenters,
    nearMiddle,
    nudged,
} from './recipes';

/** The most lights a floor of flats or staff rooms gives, corridor and rooms together. */
const roomLights = 18;

/**
 * Guest rooms with the doors standing open: a corridor with a row of rooms either side, each with a
 * wardrobe by its door, a bathroom of its own behind a door of its own, a bed, a desk at the window, a
 * television and minibar, curtains drawn, a suitcase left open.
 */
const guestRooms: Archetype = {
    zone: 'hotel',
    label: 'Guest rooms',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size } = context;
        const { rooms, frame, corridor } = cellularPlan(context, {
            corridorWidth: 2,
            roomLength: [4.2, 4.9],
            doorBand: [0.4, 0.8],
        });
        const { runner, stars, lamps, horror } = starLookOf(context);
        if (runner) context.mesh.level(runner, frame.rect([0, size], [size / 2 - 0.6, size / 2 + 0.6]), 0.004);
        const states = starRandom(context, 'lamps');
        for (const along of gridCenters(size, 4)) {
            const at = frame.point(along, size / 2);
            const state = stars <= 2 ? fixtureState(states, lamps, context.blackoutAt(at)) : 'lit';
            addHotelLamp(context, at, frame.axis, state);
        }
        const stays = rooms.map((room) => {
            const avoid = room.doorway ? [doorwayApproach(room.doorway)] : [];
            const site: StaySite = { clear: clearFloorOf(context, room.rect), doorSide: room.doorSide, avoid };
            return furnishStay(context, site, { ensuite: 'wanted', lights: 2, windows: true });
        });
        // Hung last, once each room is furnished, so every leaf knows how far it can swing.
        for (const { doorway } of rooms) if (doorway) hangRoomDoor(context, doorway, guestRoomLook(context));
        for (const stay of stays) stay?.hangDoors();
        numberRooms(context, rooms);
        if (horror)
            stageCorridor(
                context,
                starRandom(context, 'horror'),
                horror,
                corridorOfRooms(frame, corridor, size, rooms),
            );
    },
};

type FlatRole = 'living' | 'bedroom' | 'bathroom' | 'studio';
type FlatState = 'lived' | 'sheeted' | 'bare';

/** Floors of flats: living rooms behind the front doors, bedrooms behind them, narrow rooms for bathrooms. */
const flatPlan: PlanStyle = {
    layouts: { spine: 4, ring: 1 },
    corridorWidth: [1.6, 2],
    roomWidth: [2.2, 5.6],
    roomDepth: 4.5,
    hall: 0,
    door: { width: 0.95, height: 2.15 },
    locked: 0.06,
    connecting: 0.1,
    core: { sealed: 3, rooms: 1 },
};

/** What a plan room is in its flat: by its shape, and by whether it is entered through another. */
const flatRoleOf = (plan: FloorPlan, room: PlanRoom): FlatRole => {
    if (roomShape(room).short < 3.1) return 'bathroom';
    if (room.inner) return 'bedroom';
    const bedroomBehind = plan.rooms.some(
        (other) => other.inner && other.doors.some((door) => door.spaces.includes(room.id)),
    );
    return bedroomBehind ? 'living' : 'studio';
};

/** A bathroom, tiled: a bath with a shower over it, a toilet and a basin under a mirror, on whichever walls they fit. */
const furnishFlatBathroom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const fittings = tileBathroom(context, site.clear, doorGaps(room));
    const walls = random.shuffle(['back', 'start', 'end'] as const);
    const bath = againstAnyWall(context, frame, walls, [1.6, 0.72], 0, site.avoid);
    if (bath) addBathtub(context, bath, 1.6, random.chance(0.6), fittings);
    const toilet = againstAnyWall(context, frame, walls, [0.45, 0.66], 0, site.avoid);
    if (toilet) addToilet(context, toilet, fittings);
    const basin = againstAnyWall(context, frame, walls, [0.55, 0.46], 0, site.avoid);
    if (basin) addBasin(context, basin, undefined, fittings);
    if (random.chance(0.5)) addFlushLight(context, roomCentre(room), 3);
};

/** A living room with its kitchenette: a counter with a hob and sink, a table, a sofa, a television. Lights left. */
const furnishLiving = (context: ChunkContext, site: StaySite, sheeted: boolean): void => {
    const { random } = context;
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const walls = random.shuffle(['start', 'end', 'back'] as const);
    const cover = random.pick(['velvet', 'grandVelvetGreen', 'damask', 'fabric'] as const);
    const kitchenette = againstAnyWall(context, frame, walls, [2.4, 0.6], 0.3, site.avoid);
    if (kitchenette) addKitchenette(context, kitchenette, 2.4);
    const sofa = againstAnyWall(context, frame, walls, [2, 0.9], 0.45, site.avoid);
    const table = frame.point(frame.width * random.range(0.4, 0.6), frame.depth * random.range(0.45, 0.65));
    const tableFloor = rectAround(table, 0.85, 1);
    const isInTheWay = site.avoid.some((rect) => rectsOverlap(rect, tableFloor));
    const tableTaken = !isInTheWay && context.placement.claim(tableFloor, { borderMargin: 0.05 });
    if (sheeted) {
        if (sofa) addDustSheet(context, sofa, [2, 0.95], 0.95);
        if (tableTaken) addDustSheet(context, { position: table, turns: 0 }, [1.3, 1.3], 0.8);
        return;
    }
    if (sofa) addSofa(context, sofa, cover, 2);
    if (tableTaken)
        addDiningTable(context, { position: table, turns: random.pick([0, 1]) }, { seats: 4, material: 'woodPanel' });
    const television = againstAnyWall(context, frame, walls, [0.7, 0.5], 0.25, site.avoid);
    if (television) addTelevision(context, television, random.chance(0.3));
    const shelves = againstAnyWall(context, frame, walls, [1.2, 0.5], 0.3, site.avoid);
    if (shelves) addBookcase(context, shelves, 1.2, 'grandOak');
    const lamp = againstAnyWall(context, frame, walls, [0.45, 0.45], 0.22, site.avoid);
    if (lamp) addFloorLamp(context, lamp, random.chance(0.6));
    const suitcase = againstAnyWall(context, frame, walls, [0.9, 0.5], 0.3, site.avoid);
    if (suitcase && random.chance(0.4)) addSuitcases(context, suitcase);
};

/** Furniture put under dust sheets in a bedroom or studio: the bed, an armchair, a wardrobe. */
const shroudBedroom = (context: ChunkContext, site: StaySite): void => {
    const { random } = context;
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const walls = random.shuffle(['start', 'end', 'back'] as const);
    const bed = againstAnyWall(context, frame, walls, [1.7, 2.2], 1.15, site.avoid);
    if (bed) addDustSheet(context, bed, [1.8, 2.3], 0.75);
    const wardrobe = againstAnyWall(context, frame, walls, [1.2, 0.62], 0.3, site.avoid);
    if (wardrobe) addDustSheet(context, wardrobe, [1.2, 0.62], 2);
    const armchair = againstAnyWall(context, frame, walls, [0.9, 0.9], 0.45, site.avoid);
    if (armchair) addDustSheet(context, armchair, [0.9, 0.9], 0.9);
};

/** Flats of a floor: some lived in, some under dust sheets, some stripped bare. */
const flatState = (random: ChunkContext['random']): FlatState => random.weighted({ lived: 4, sheeted: 1.5, bare: 0.6 });

/**
 * A floor of serviced flats: a corridor of front doors, living rooms with their kitchenettes, bedrooms
 * behind them, narrow tiled bathrooms, and studios with all of it in one room. Some are lived in, with
 * the lamps on and a suitcase unpacked; some stand under dust sheets; some are bare.
 */
const apartmentFloor: Archetype = {
    zone: 'hotel',
    label: 'Apartment floor',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        const plan = layFloorPlan(context, flatPlan);
        const { door, runner, lamps, stars, horror } = starLookOf(context);
        buildFloorPlan(context, plan, {
            leaf: door.style,
            paint: door.paint,
            casing: 'doorFrame',
            leafOpen: 0,
            fireDoors: 10,
        });
        lowerCorridors(context, plan);
        if (runner) layRunners(context, plan, runner);
        const used = lightPlan(context, plan, {
            spacing: 4.5,
            odds: stars <= 2 ? lamps : { flickering: 0.04, dead: 0.08 },
            budget: 8,
            soffit: true,
            corridor: (point, axis, state) => addHotelLamp(context, point, axis, state),
            reach: 0,
        });
        // Rooms of one flat share its state: a bedroom takes the one drawn for the living room in front of it.
        const states = new Map<number, FlatState>();
        const stateOf = (room: PlanRoom): FlatState => {
            const key = room.inner
                ? (room.doors.flatMap((door) => door.spaces).find((id) => id > 0 && id !== room.id) ?? room.id)
                : room.id;
            if (!states.has(key)) states.set(key, flatState(random));
            return states.get(key) as FlatState;
        };
        const stays: ((() => void) | undefined)[] = [];
        let lights = roomLights - used;
        for (const room of openRooms(plan)) {
            const role = flatRoleOf(plan, room);
            const state = stateOf(room);
            const site = siteOfFlatRoom(room);
            if (role === 'bathroom') furnishFlatBathroom(context, room);
            else if (state === 'bare') continue;
            else if (state === 'sheeted') {
                if (role === 'living') furnishLiving(context, site, true);
                else shroudBedroom(context, site);
                continue;
            } else if (role === 'living') furnishLiving(context, site, false);
            else {
                const stay = furnishStay(context, site, {
                    ensuite: role === 'studio' ? 'wanted' : 'none',
                    lights: Math.min(2, lights),
                    windows: true,
                });
                if (stay) {
                    lights -= stay.lights;
                    stays.push(stay.hangDoors);
                }
                if (role === 'studio') furnishLiving(context, site, false);
            }
            if (lights > 0 && random.chance(0.6)) {
                addFlushLight(context, roomCentre(room), 5);
                lights--;
            }
        }
        hangPlanDoors(context, plan, () => ({
            ...leftDoor(random, door.style, { shut: 4, ajar: 2, open: 3 }),
            paint: door.paint,
        }));
        for (const hang of stays) hang?.();
        numberPlanDoors(context, plan);
        if (horror) stagePlan(context, starRandom(context, 'horror'), horror, plan);
    },
};

/** Rooms off a staff corridor: plain plaster over tiled dados, a tube light, a bare floor. */
const staffPlan: PlanStyle = {
    layouts: { spine: 3, warren: 2 },
    corridorWidth: [1.4, 1.8],
    roomWidth: [2.6, 3.8],
    roomDepth: 5,
    hall: 0,
    door: { width: 0.9, height: 2.05 },
    locked: 0.08,
    connecting: 0.05,
};

type StaffRoom = 'bunks' | 'single' | 'common' | 'washroom';

/** Bunk beds against the walls with a bank of lockers, a table and a chair between. */
const furnishBunks = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const [first, second] = roomSides(room).long;
    for (const side of [first, second]) {
        const bunk = claimAgainstRoomWall(context, room.rect, side, [1.2, 2.2], 1.1, random.range(-0.6, 0.6));
        if (bunk && random.chance(0.85)) addBunkBed(context, bunk);
    }
    const lockers = claimAgainstRoomWall(
        context,
        room.rect,
        roomSides(room).ends[1],
        [1.6, 0.5],
        0.5,
        random.range(-0.4, 0.4),
    );
    if (lockers) addLockerBank(context, lockers, 1.6);
};

/** A single room: an iron bed, a locker, a table with a chair, a plant on the sill. */
const furnishSingle = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const sides = roomSides(room);
    const bed = claimAgainstRoomWall(context, room.rect, sides.long[0], [1.0, 2.1], 1.05, random.range(-0.5, 0.5));
    if (bed) addIronBed(context, bed);
    const lockers = claimAgainstRoomWall(context, room.rect, sides.long[1], [1.2, 0.5], 0.5, random.range(-0.5, 0.5));
    if (lockers) addLockerBank(context, lockers, 1.2);
    const table = claimAgainstRoomWall(context, room.rect, sides.ends[0], [0.8, 0.5], 0.3, random.range(-0.3, 0.3));
    if (table) addLampTable(context, nudged(random, table, 0.1), true, random.chance(0.5));
    const chair = roomCentre(room);
    if (random.chance(0.5) && freeInRoom(room, chair, [0.35, 0.35]) && context.placement.claim(rectAround(chair, 0.35)))
        addGiltChair(context, anyWay(random, chair));
};

/** A common room: a kitchenette along a wall, a table and mismatched chairs, a sofa given by the hotel. */
const furnishCommon = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const sides = roomSides(room);
    const kitchenette = claimAgainstRoomWall(context, room.rect, sides.long[0], [2.4, 0.6], 0.3, 0);
    if (kitchenette) addKitchenette(context, kitchenette, 2.4);
    const sofa = claimAgainstRoomWall(context, room.rect, sides.long[1], [2, 0.9], 0.45, random.range(-0.4, 0.4));
    if (sofa) addSofa(context, sofa, 'fabricDark', 2);
    const centre = roomCentre(room);
    if (context.placement.claim(rectAround(centre, 0.85, 1), { borderMargin: 0.05 }))
        addDiningTable(
            context,
            { position: centre, turns: roomShape(room).axis === 'x' ? 0 : 1 },
            { seats: 4, material: 'laminate' },
        );
};

/** Showers, a row of basins and toilet stalls down the long walls of a washroom, tiled to the shoulder. */
const furnishWashroom = (context: ChunkContext, room: PlanRoom): void => {
    const { interior } = room;
    // The staff's is plain tile in any good hotel, and in a bad one no worse than the guests'.
    const { stars } = starLookOf(context);
    const { floor, wall, fittings } = bathLookOf(context);
    context.mesh.level(stars <= 2 ? floor : 'serviceFloor', interior, 0.006);
    skinWalls(context, interior, stars <= 2 ? wall : 'spaWall', 1.8, doorGaps(room));
    const [first, second] = roomSides(room).long;
    alongRoomWall(context, room, first, 1.4, [1.2, 1.3], (placement) => addShowerStall(context, placement, 1.2), 0.1);
    alongRoomWall(
        context,
        room,
        second,
        1.0,
        [0.9, 1.5],
        (placement) => addToiletStall(context, placement, fittings),
        0,
    );
    const length = Math.min(3, roomShape(room).long - 1.6);
    const basins = length >= 1.2 && claimAgainstRoomWall(context, room.rect, roomSides(room).ends[0], [length, 0.6], 0);
    if (basins) addWashstand(context, basins, length);
};

/**
 * The staff corridor behind the grand hotel: bare floor, tube lights and tiled dados, small rooms with bunk
 * beds and lockers, single rooms with an iron bed, a common room with a kitchenette, and one shared washroom.
 */
const staffQuarters: Archetype = {
    zone: 'hotel',
    label: 'Staff quarters',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { random } = context;
        const plan = layFloorPlan(context, staffPlan);
        buildFloorPlan(context, plan, {
            finish: { lower: 'serviceWall', upper: 'plaster', wainscotHeight: 1.3 },
            leaf: 'flush',
            casing: 'doorFrame',
            leafOpen: 0,
        });
        for (const { rect } of plan.corridors) context.mesh.level('laminate', rect, 0.004);
        lowerCorridors(context, plan);
        const used = lightPlan(context, plan, {
            spacing: 4,
            odds: { flickering: 0.12, dead: 0.12 },
            budget: 8,
            soffit: true,
            corridor: (point, axis, state) => addTubeLight(context, point, axis, state),
            reach: 0.67,
        });
        const open = openRooms(plan);
        const washroom = open.length > 2 ? random.pick(open.filter((room) => roomShape(room).long >= 3.4)) : undefined;
        let lights = roomLights - used;
        for (const room of open) {
            const kind: StaffRoom =
                room === washroom ? 'washroom' : random.weighted({ bunks: 3, single: 3, common: 1, washroom: 0 });
            if (kind === 'washroom') furnishWashroom(context, room);
            else if (kind === 'bunks') furnishBunks(context, room);
            else if (kind === 'single') furnishSingle(context, room);
            else furnishCommon(context, room);
            if (lights > 0 && random.chance(0.6)) {
                addTubeLight(
                    context,
                    roomCentre(room),
                    roomShape(room).axis,
                    random.chance(0.15) ? 'flickering' : 'lit',
                );
                lights--;
            }
        }
        hangPlanDoors(context, plan, () => leftDoor(random, 'flush', { shut: 5, ajar: 2, open: 2 }));
    },
};

/** The longer stretch of the edge wall at `side` clear of its opening, for a wall of glass; null under 3 m. */
const glassSpan = (context: ChunkContext, side: Side): Vec2 | null => {
    const opening = openSpanOf(context.info.edges[side].shape);
    const last = context.size - 0.8;
    const free: Vec2[] = opening
        ? [
              [0.8, opening[0] - 0.5],
              [opening[1] + 0.5, last],
          ]
        : [[0.8, last]];
    const [longest] = free.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    return longest[1] - longest[0] >= 3 ? longest : null;
};

/** A bar of the penthouse: a counter on a wall that is not glass, its stools drawn up. */
const penthouseBar = (context: ChunkContext, glazed: readonly Side[]): void => {
    const { random } = context;
    const length = random.pick([3.6, 4.4]);
    for (const side of random.shuffle(sides.filter((candidate) => !glazed.includes(candidate)))) {
        const bar = claimAgainstRoomWall(
            context,
            { x0: 0, z0: 0, x1: context.size, z1: context.size },
            side,
            [length, 1.9],
            0.45,
            random.range(-3, 3),
        );
        if (!bar) continue;

        addBarCounter(context, bar, length);
        return;
    }
};

/**
 * The penthouse: one open room across the chunk, a wall or two of glass over a night city, a seating pit
 * sunk in the floor with sofas round a low table, a bar, a grand piano and a rug. One
 * lamp is lit, down in the pit, so the city's light does most of the work.
 */
const penthouse: Archetype = {
    zone: 'hotel',
    label: 'Penthouse',
    weight: 0.9,
    build: (context) => {
        const { random } = context;
        context.standAlone();
        context.raiseCeiling(6.2);
        const windowed = random.shuffle([...sides]).flatMap((side) => {
            const span = glassSpan(context, side);
            return span ? [{ side, span }] : [];
        });
        const glazed = windowed.slice(0, random.integer(1, 2));
        for (const { side, span } of glazed) addNightGlass(context, side, span);
        const middle = nearMiddle(context, 1);
        const pit: Rect = { x0: middle[0] - 2.2, z0: middle[1] - 1.8, x1: middle[0] + 2.2, z1: middle[1] + 1.8 };
        if (context.placement.isFree(expandRect(pit, 0.6), { borderMargin: 1 })) {
            const depth = 0.45;
            addSunkenFloor(context, pit, {
                depth,
                floor: 'velvet',
                wall: 'woodPanel',
                stairs: [random.pick(['n', 's', 'e', 'w'] as const)],
            });
            context.placement.reserve(expandRect(pit, 0.4));
            const cover = random.pick(['velvet', 'grandVelvetBlue', 'grandLeather', 'plumVelvet'] as const);
            for (const [at, turns] of [
                [[middle[0], pit.z0 + 0.5], 0],
                [[middle[0], pit.z1 - 0.5], 2],
            ] as const)
                addSofa(context, { position: [...at], turns, elevation: -depth }, cover, 2.6);
            addLampTable(context, { position: middle, turns: 0, elevation: -depth }, true);
        }
        penthouseBar(
            context,
            glazed.map(({ side }) => side),
        );
        const piano = claimFreeSpot(context, random, [1, 1.8], { clearance: 0.5, margin: 1.4 });
        if (piano && random.chance(0.6)) addGrandPiano(context, { position: piano, turns: random.pick([0, 2]) });
        // One armchair drawn up to the middle of each window.
        for (const { side, span } of glazed) {
            const seat = pointOnSide(context, side, middleOfSpan(span), 2.2);
            if (context.placement.claim(rectAround(seat, 0.5)))
                addArmchair(context, { position: seat, turns: facingInto(oppositeSide[side]) });
        }
    },
};

export const hotelStayArchetypes = { guestRooms, apartmentFloor, staffQuarters, penthouse } satisfies Record<
    string,
    Archetype
>;
