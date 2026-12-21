import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addDoNotDisturb, hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addGallery as addGalleryRound } from '../../construction/elements/galleries';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addEdgeGuard, addSlab, orientedRect, polar } from '../../construction/elements/organic';
import { addSpiralStair } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    buildFloorPlan,
    type FloorPlan,
    hangPlanDoors,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
    spaces,
} from '../../construction/floorPlan';
import { addVendingMachine } from '../../construction/props/cityProps';
import {
    addArmchair,
    addBanquette,
    addBed,
    addChandelier,
    addFlushLight,
    addGiltChair,
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
    addRoomTray,
    addServiceTrolley,
    addUrn,
} from '../../construction/props/grandProps';
import {
    addBookcase,
    addCoatStand,
    addDiningTable,
    addSofa,
    addSuitcases,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addDesk } from '../../construction/props/officeProps';
import { addBunkBed } from '../../construction/props/salonProps';
import { addWashstand } from '../../construction/props/serviceProps';
import { addPlant } from '../../construction/props/spaProps';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { addArtwork, hangPaintings, linePlinths, paintingSubjects } from '../artworks';
import { furnishAgainstWall, furnishFreely } from '../furnishings';
import { againstAWall } from '../seating';
import { spiralOf, stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { maybeDaylight } from './grandKit';
import { hotelRoomArchetypes } from './hotelRooms';
import {
    clearFloorOf,
    doorwayApproach,
    furnishStay,
    layRunners,
    privateDining,
    type Stay,
    type StaySite,
    siteOfPlanRoom,
} from './hotelStayKit';
import { hotelStayArchetypes } from './hotelStays';
import { hotelSuiteArchetypes } from './hotelSuite';
import {
    buildStairHall,
    climbTo,
    climbToTheRest,
    planGalleryClimb,
    raisedCeiling,
    raisedOpeningWithin,
} from './levels';
import {
    addCeilingGlobe,
    addRoomWallPanel,
    alongRoomWall,
    backWallOf,
    dressCore,
    freeInRoom,
    lightPlan,
    lowerCorridors,
    lowerRoomCeiling,
    placeHall,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    anyWay,
    askew,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
    gridCenters,
    nudged,
    quarterTurns,
    randomTurns,
    turnsToSide,
    turnsToward,
} from './recipes';

/** What lies under a seating group: a velvet, damask or plain carpet rug, or the bare floor. */
const rugs = ['velvet', 'velvet', 'damask', 'hotelCarpet', 'fabricDark', undefined] as const;

/**
 * Armchairs about a lamp table on a rug, if the floor is free: two across it, now and then a third, a
 * banquette in place of one, or a gilt chair pulled up; some of them swung away, some not there at all.
 */
const seatingGroup = (context: ChunkContext, center: Vec2): boolean => {
    const { random } = context;
    const alongX = random.chance(0.5);
    const area = alongX ? rectAround(center, 1.3, 0.8) : rectAround(center, 0.8, 1.3);
    if (!context.placement.claim(area)) return false;

    const rug = random.pick(rugs);
    if (rug) context.mesh.level(rug, expandRect(area, -0.05), 0.006);
    addLampTable(context, { position: center, turns: 0, pose: askew(random, 3) }, random.chance(0.8));
    for (const sign of [-1, 1]) {
        if (random.chance(0.08)) continue;
        const offset: Vec2 = alongX ? [sign * 0.85, 0] : [0, sign * 0.85];
        const position: Vec2 = [center[0] + offset[0], center[1] + offset[1]];
        // Swung a little towards each other, or the window, as people leave them.
        if (random.chance(0.12))
            addGiltChair(context, {
                position,
                turns: turnsToward([-offset[0], -offset[1]]),
                pose: askew(random, 0.5),
            });
        else
            addArmchair(context, {
                position,
                turns: turnsToward([-offset[0], -offset[1]]),
                pose: askew(random, 0.3),
            });
    }
    return true;
};

/**
 * How a guest room's door is found: mostly shut, some ajar, some left wide, and now and then a "do not
 * disturb" card on its knob, most often on a door that is shut.
 */
const guestDoor = (random: SeededRandom) => {
    const look = leftDoor(random, 'panel');
    const sign = random.chance(look.initial > 0.5 ? 0.04 : 0.24) ? ('doNotDisturb' as const) : undefined;
    return { ...look, sign };
};

/**
 * Real doors in the doorways of a guest floor's open rooms, each swinging into the room it belongs to.
 * The shut leaves of the rooms no one enters keep their place, a card now and then on the corridor side.
 */
const hangGuestDoors = (context: ChunkContext, plan: FloorPlan): void => {
    const { random } = context;
    const lockedRooms = new Set(plan.rooms.filter((room) => room.locked).map((room) => room.id));
    for (const door of plan.doors) {
        const lockedSide = door.spaces.findIndex((space) => lockedRooms.has(space));
        if (lockedSide < 0 || !random.chance(0.22)) continue;
        // The shut leaf stands in the middle of the wall; the corridor is the side away from the room.
        const out = lockedSide === 1 ? -1 : 1;
        const point = (along: number, across: number): Vec2 => (door.axis === 'x' ? [along, across] : [across, along]);
        addDoNotDisturb(context, point(door.span[1] - 0.09, door.at + out * 0.0225), point(0, out));
    }
    hangPlanDoors(context, plan, (door) => {
        const room = door.spaces[door.into > 0 ? 1 : 0];
        const fromCorridor = door.spaces.includes(spaces.corridor) && room !== spaces.corridor;
        const look = guestDoor(random);
        return { ...look, sign: fromCorridor ? look.sign : undefined };
    });
};

/** The two walls of a room either side of the line from its door to its back wall. */
const sideWallsOf = (back: Side): [Side, Side] => (back === 'n' || back === 's' ? ['w', 'e'] : ['n', 's']);

const hotelCorridor: Archetype = {
    zone: 'hotel',
    label: 'Guest corridor',
    takesStairs: false,
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame, corridor } = cellularPlan(context, {
            corridorWidth: 2,
            roomLength: [3.6, 4.8],
            corridorAt: 5.7,
        });
        const middle = (corridor[0] + corridor[1]) / 2;
        context.mesh.level('velvet', frame.rect([0, size], [middle - 0.6, middle + 0.6]), 0.004);
        for (const along of gridCenters(size, 4)) addFlushLight(context, frame.point(along, middle), 6);
        const stays: Stay[] = [];
        for (const room of rooms) {
            const deep = (frame.axis === 'x' ? room.rect.z1 - room.rect.z0 : room.rect.x1 - room.rect.x0) > 6;
            if (deep) {
                const avoid = room.doorway ? [doorwayApproach(room.doorway)] : [];
                const site: StaySite = { clear: clearFloorOf(context, room.rect), doorSide: room.doorSide, avoid };
                const stay = furnishStay(context, site, { ensuite: 'wanted', lights: 1, windows: true });
                if (stay) stays.push(stay);
                continue;
            }
            const back = oppositeSide[room.doorSide];
            const bed = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15);
            if (bed) {
                addBed(context, bed);
                const stand = claimAgainstRoomWall(context, room.rect, back, [0.7, 0.7], 0.45, 1.35);
                if (stand) addLampTable(context, stand, random.chance(0.85));
                const other = claimAgainstRoomWall(context, room.rect, back, [0.7, 0.7], 0.45, -1.35);
                if (other && random.chance(0.4)) addLampTable(context, other, random.chance(0.5));
            }
            if (random.chance(0.22)) {
                const chair = claimAgainstRoomWall(
                    context,
                    room.rect,
                    random.pick(sideWallsOf(back)),
                    [0.9, 0.9],
                    0.5,
                    random.range(-0.6, 0.6),
                );
                if (chair) {
                    if (random.chance(0.7)) addArmchair(context, nudged(random, chair, 0.5, 0.05));
                    else addGiltChair(context, nudged(random, chair, 0.5, 0.05));
                }
            }
            if (random.chance(0.7)) addFlushLight(context, rectCenter(room.rect), 5);
            if (random.chance(0.2)) {
                const cart = claimAgainstRoomWall(context, room.rect, room.doorSide, [1.1, 0.7], 1.3, -1);
                if (cart) {
                    if (random.chance(0.25)) addServiceTrolley(context, nudged(random, cart, 0.4, 0.1));
                    else addLuggageCart(context, nudged(random, cart, 0.4, 0.1));
                }
            }
            if (random.chance(0.16)) {
                const tray = claimAgainstRoomWall(
                    context,
                    room.rect,
                    room.doorSide,
                    [0.6, 0.45],
                    0.5,
                    random.range(-0.6, 0.6),
                );
                if (tray) addRoomTray(context, nudged(random, tray, 0.5));
            }
            if (random.chance(0.65))
                furnishAgainstWall(
                    context,
                    random,
                    room.rect,
                    random.pick(sideWallsOf(back)),
                    'guestRoom',
                    random.range(-0.6, 0.6),
                );
        }
        // Hung last, once each room is furnished, so every leaf knows how far it can swing.
        for (const { doorway } of rooms) if (doorway) hangRoomDoor(context, doorway, guestDoor(random));
        for (const stay of stays) stay.hangDoors();
    },
};

/** Rooms off a lobby or a dining room: lounges, offices, a cloakroom, a kitchen, a private dining room. */
const publicRooms: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.8, 2.2],
    roomWidth: [3.2, 5.6],
    roomDepth: 5,
    hall: 0.06,
    door: { width: 1.2, height: 2.3 },
    locked: 0.2,
    connecting: 0.15,
};

/** Things against a room's walls from `pool`, and a seating group in its middle where it fits. */
const loungeRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    for (const side of random.shuffle(['n', 'e', 's', 'w'] as Side[]).slice(0, 2))
        furnishAgainstWall(context, random, room.rect, side, 'lobby', random.range(-0.8, 0.8));
    if (roomShape(room).short >= 3.4) seatingGroup(context, roomCentre(room));
};

/** Luggage nobody came back for: carts and cases along the walls. */
const luggageRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    for (const side of roomSides(room).long)
        alongRoomWall(
            context,
            room,
            side,
            1.2,
            [1, 0.7],
            (placement) => {
                if (random.chance(0.4)) addLuggageCart(context, nudged(random, placement, 0.12, 0.03));
                else if (random.chance(0.8)) addSuitcases(context, nudged(random, placement, 0.3, 0.03));
            },
            0.4,
        );
};

/** Coat stands and racks down a cloakroom, a counter across its door. */
const cloakroom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    for (const side of roomSides(room).long)
        alongRoomWall(
            context,
            room,
            side,
            0.9,
            [0.6, 0.6],
            (placement) => {
                if (random.chance(0.75)) addCoatStand(context, nudged(random, placement, 0.4, 0.05));
            },
            0.35,
        );
};

/** The manager's office behind the desk: a desk facing the door, a cabinet, papers. */
const managerOffice = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const desk = claimAgainstRoomWall(context, room.rect, back, [1.5, 0.75], 1.2, random.range(-0.4, 0.4));
    if (desk) addDesk(context, desk);
    const side = random.pick(sideWallsOf(back));
    furnishAgainstWall(context, random, room.rect, side, 'guestRoom', random.range(-0.6, 0.6));
};

/** Counters down the walls, trolleys left standing, crates of stores. */
const hotelKitchen = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    for (const side of roomSides(room).long) {
        const length = Math.min(4, roomShape(room).long - 1.4);
        const counter = length >= 1.4 && claimAgainstRoomWall(context, room.rect, side, [length, 0.6], 0);
        if (counter) addWashstand(context, counter, length);
    }
    const { interior } = room;
    for (let attempt = 0; attempt < 5; attempt++) {
        const at: Vec2 = [
            random.range(interior.x0 + 0.8, interior.x1 - 0.8),
            random.range(interior.z0 + 0.8, interior.z1 - 0.8),
        ];
        if (!freeInRoom(room, at, [0.7, 0.7]) || !context.placement.claim(rectAround(at, 0.5))) continue;
        addServiceTrolley(context, anyWay(random, at));
        return;
    }
};

type PublicRoomKind = 'lounge' | 'luggage' | 'cloak' | 'office' | 'dining' | 'kitchen';

/** How low the ceiling of a room off a tall hall is, in metres. */
const sideRoomCeiling = 3;

/** Lowers the ceilings of `rooms` under a hall made `height` high. */
const lowerSideRooms = (context: ChunkContext, rooms: PlanRoom[], height: number): void => {
    if (context.ceilingHeight - height < 0.5) return;
    for (const room of rooms) lowerRoomCeiling(context, room, height);
};

const furnishPublicRoom = (
    context: ChunkContext,
    room: PlanRoom,
    odds: Partial<Record<PublicRoomKind, number>>,
    ceiling = context.ceilingHeight,
) => {
    const kind = context.random.weighted(odds);
    if (kind === 'dining' && privateDining(context, room)) return;
    if (kind === 'luggage') luggageRoom(context, room);
    else if (kind === 'cloak') cloakroom(context, room);
    else if (kind === 'office') managerOffice(context, room);
    else if (kind === 'kitchen') hotelKitchen(context, room);
    else loungeRoom(context, room);
    if (!context.random.chance(0.75)) return;

    if (ceiling < context.ceilingHeight) addCeilingGlobe(context, roomCentre(room), ceiling, 'lit');
    else addFlushLight(context, roomCentre(room), 5);
};

/** The reception desk across the hall's end or along a wall, staff space behind it. */
const receptionIn = (context: ChunkContext, hall: Rect, sides: readonly Side[]): void => {
    for (const side of context.random.shuffle([...sides])) {
        for (const length of [5, 3.6]) {
            const desk = claimAgainstRoomWall(context, hall, side, [length, 0.8], 1.6, context.random.range(-1, 1));
            if (!desk) continue;
            addReceptionDesk(context, desk, length);
            return;
        }
    }
};

/**
 * The lobby: a hall with the reception desk, columns, chandeliers and armchairs in groups, and off it a
 * lounge, the luggage room, the cloakroom and the office behind the desk.
 */
const lobby: Archetype = {
    zone: 'hotel',
    label: 'Lobby',
    weight: 1.2,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(random.pick([6, 7.2]));
        const { frame, along, across, rect } = placeHall(context, [9, 12], 0.5);
        const plan = layFloorPlan(context, publicRooms, { halls: [rect] });
        buildFloorPlan(context, plan, { leaf: 'woodPanel', casing: 'doorFrame', leafOpen: 0.8 });
        lowerSideRooms(context, openRooms(plan), sideRoomCeiling);
        addCeilingBeams(context, rect, ['x', 'z'], { spacing: 3.2, width: 0.4, depth: 0.55, material: 'woodPanel' });
        receptionIn(context, rect, [frame.startSide, frame.endSide, ...frame.acrossSides]);
        const [a0, a1] = along;
        const [c0, c1] = across;
        for (const at of [a0 + (a1 - a0) / 4, a0 + ((a1 - a0) * 3) / 4]) {
            for (const by of [c0 + (c1 - c0) / 4, c0 + ((c1 - c0) * 3) / 4]) {
                const centre = frame.point(at, by);
                if (!context.placement.claim(rectAround(centre, 0.5))) continue;
                addColumn(context, centre, { style: 'square', radius: 0.32, material: 'woodPanel' });
            }
        }
        const middle = rectCenter(rect);
        addChandelier(context, middle, context.ceilingHeight - 2.2, 0.9);
        for (const at of [a0 + (a1 - a0) / 4, a0 + ((a1 - a0) * 3) / 4])
            addChandelier(context, frame.point(at, (c0 + c1) / 2), context.ceilingHeight - 1.8, 0.5);
        let groups = 0;
        const wanted = random.pick([1, 2, 2]);
        for (let attempt = 0; attempt < 16 && groups < wanted; attempt++) {
            const centre = frame.point(random.range(a0 + 2.5, a1 - 2.5), random.range(c0 + 2.5, c1 - 2.5));
            if (seatingGroup(context, centre)) groups++;
        }
        for (let attempt = 0; attempt < 6; attempt++) {
            const position = frame.point(random.range(a0 + 1, a1 - 1), random.range(c0 + 1, c1 - 1));
            if (!context.placement.claim(rectAround(position, 0.6))) continue;
            const piece = random.weighted({ plant: 5, cart: 1.4, urn: 1.4, chair: 1, trolley: 0.6 });
            if (piece === 'plant') addPlant(context, { position, turns: 0 }, random.range(1.3, 1.9));
            else if (piece === 'cart') addLuggageCart(context, anyWay(random, position));
            else if (piece === 'urn') addUrn(context, { position, turns: randomTurns(random) }, random.range(1.2, 1.7));
            else if (piece === 'chair') addGiltChair(context, anyWay(random, position));
            else addServiceTrolley(context, anyWay(random, position));
        }
        for (const room of openRooms(plan))
            furnishPublicRoom(context, room, { lounge: 3, luggage: 1.5, cloak: 1, office: 1.5 }, sideRoomCeiling);
        if (random.chance(0.45)) addArtwork(context, random, 'small');
        hangPaintings(context, random, { count: random.integer(0, 2), frame: 'gold', width: [0.8, 1.6] });
    },
};

/**
 * The dining room: tables laid in rows down a hall under chandeliers, every place set, nobody served; off
 * it the kitchen, private dining rooms and a lounge to wait in.
 */
const diningRoom: Archetype = {
    zone: 'hotel',
    label: 'Dining room',
    weight: 1.2,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(random.pick([4.8, 5.4]));
        const { frame, along, across, rect } = placeHall(context, [8, 11], 0.4);
        const plan = layFloorPlan(context, publicRooms, { halls: [rect] });
        buildFloorPlan(context, plan, { leaf: 'woodPanel', casing: 'doorFrame', leafOpen: 0.8 });
        lowerSideRooms(context, openRooms(plan), sideRoomCeiling);
        addCeilingBeams(context, rect, [frame.axis === 'x' ? 'z' : 'x'], {
            spacing: 2.4,
            width: 0.3,
            depth: 0.45,
            material: 'woodPanel',
        });
        const daylit = maybeDaylight(context, 0.45, {
            walls: 1,
            glass: ['backlitPanesWarm', 'backlitLeaded', 'backlitMilk'],
            layout: 'tall',
            frame: 'brass',
        });
        const [a0, a1] = along;
        const [c0, c1] = across;
        // One hall, one kind of table: dark panelled wood, teak, or the pale laminate of a dining car.
        const tableWood = random.pick(['woodPanel', 'woodPanel', 'teak', 'laminate'] as const);
        const columns = Math.floor((a1 - a0 - 2) / 2.4);
        const rows = Math.floor((c1 - c0 - 2) / 3);
        for (let column = 0; column < columns; column++) {
            for (let row = 0; row < rows; row++) {
                const at = (a0 + a1) / 2 + (column - (columns - 1) / 2) * 2.4;
                const by = (c0 + c1) / 2 + (row - (rows - 1) / 2) * 3;
                const centre = frame.point(at, by);
                const footprint = frame.rect([at - 0.8, at + 0.8], [by - 1.25, by + 1.25]);
                if (!random.chance(0.9) || !context.placement.claim(footprint)) continue;
                addDiningTable(context, nudged(random, { position: centre, turns: frame.facingAlong(1) }, 0.06), {
                    seats: 4,
                    material: tableWood,
                });
            }
        }
        for (const at of [a0 + (a1 - a0) / 4, (a0 + a1) / 2, a0 + ((a1 - a0) * 3) / 4])
            if (random.chance(daylit ? 0.3 : 0.85))
                addChandelier(context, frame.point(at, (c0 + c1) / 2), context.ceilingHeight - 1.6, 0.6);
        // Chairs pushed back from the tables, one on its side, a trolley left in the aisle.
        for (let chair = 0; chair < random.integer(0, 4); chair++) {
            const position = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.4, margin: 1.2 });
            if (position) addGiltChair(context, anyWay(random, position), chair === 0 && random.chance(0.2));
        }
        if (random.chance(0.4)) {
            const position = claimFreeSpot(context, random, [0.6, 0.9], { clearance: 0.4, margin: 1.2 });
            if (position) addServiceTrolley(context, anyWay(random, position));
        }
        for (const room of openRooms(plan))
            furnishPublicRoom(context, room, { dining: 3, kitchen: 2, lounge: 1.5, luggage: 0.5 }, sideRoomCeiling);
        hangPaintings(context, random, { count: random.integer(0, 2), frame: 'gold', width: [0.8, 1.4] });
    },
};

/** How far along the edge at `side` a point lies. */
const alongEdge = (side: Side, [x, z]: Vec2): number => (side === 'n' || side === 's' ? x : z);

/**
 * A gallery along one wall at `top`, against it from corner 1 to corner 2, guarded on its ends and on its
 * room side except where `entry` (a range across it) meets it.
 */
const addGallery = (context: ChunkContext, corners: Vec2[], top: number, entry: [Vec2, Vec2]): void => {
    const guard = stairLookFor(context).guard;
    addSlab(context, corners, top, {
        thickness: 0.45,
        material: 'hotelCarpet',
        sideMaterial: 'woodPanel',
        underside: 'hotelCeiling',
        guard,
        openEdges: [1, 3],
    });
    addEdgeGuard(context, corners[3], entry[0], top, guard);
    addEdgeGuard(context, entry[1], corners[0], top, guard);
};

/**
 * A lobby two storeys high, where a spiral stair winds round a brass post up to a bridge and a gallery
 * along one wall, armchairs waiting at the top beside a doorway to the floor above. It stands only below
 * a floor a storey up, which its gallery meets; any other it reaches by stairs on the walls.
 */
const spiralGallery: Archetype = {
    zone: 'hotel',
    label: 'Spiral gallery',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { size } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(8.2, raisedCeiling(context, 3.6)));
        const turns = turnsToSide(target.side);
        const at = quarterTurns(size, turns);
        const turn = (turns * Math.PI) / 2;
        const center = at([6.2, 8]);
        const [inner, outer, top] = [0.2, 1.9, target.level];
        const { doorway, reach } = galleryReach(target, at([15.8, 0]), size);
        const back = size - worldConfig.wallHalfThickness;
        // Its own stair, bridge and gallery come first; stairs to any other raised opening go round them.
        for (const [a, b] of [
            [at([12, reach[0]]), at([back, reach[1]])],
            [at([6.2 - outer - 0.5, 8 - outer - 0.5]), at([12, 8 + outer + 0.5])],
        ])
            context.placement.reserve(rectOf(a[0], a[1], b[0], b[1]));
        climbToTheRest(context, [target]);
        const sweep = Math.PI * 2.5;
        const end = addSpiralStair(context, {
            center,
            inner,
            outer,
            startAngle: -Math.PI / 2 + turn - sweep,
            sweep,
            from: 0,
            to: top,
            ...spiralOf(stairLookFor(context)),
            post: 'brass',
        });
        context.placement.reserve(rectAround(center, outer + 0.5));
        const bridgeStart = polar(center, end, (inner + outer) / 2);
        addSlab(context, orientedRect(bridgeStart, turn, 5.8, outer - inner), top, {
            thickness: 0.45,
            material: 'hotelCarpet',
            sideMaterial: 'woodPanel',
            underside: 'hotelCeiling',
            guard: stairLookFor(context).guard,
            openEdges: [1, 3],
        });
        addGallery(context, [at([12, reach[0]]), at([back, reach[0]]), at([back, reach[1]]), at([12, reach[1]])], top, [
            at([12, 7.85]),
            at([12, 6.05]),
        ]);
        furnishSpiralGallery(context, { at, turn, top, doorway });
    },
};

/**
 * How far a spiral gallery against the doorway's wall runs along it, in its own frame, where `corner`
 * is the frame's point (15.8, 0): from 1.5 to 14.5 m and on over the whole doorway. Also where the
 * doorway falls, in that frame.
 */
const galleryReach = (target: RaisedOpening, corner: Vec2, size: number): { doorway: number[]; reach: Vec2 } => {
    const flipped = Math.abs(alongEdge(target.side, corner) - size) < 0.01;
    const doorway = target.span.map((along) => (flipped ? size - along : along)).sort((a, b) => a - b);
    const edge = worldConfig.wallHalfThickness;
    const reach: Vec2 = [
        Math.max(edge, Math.min(1.5, doorway[0] - 0.3)),
        Math.min(size - edge, Math.max(14.5, doorway[1] + 0.3)),
    ];
    return { doorway, reach };
};

/**
 * A spiral gallery's furniture: armchairs on the gallery `top` up, clear of the doorway, chandeliers, and
 * seats about the floor, in the gallery's frame `at` turned `turn`.
 */
const furnishSpiralGallery = (
    context: ChunkContext,
    { at, turn, top, doorway }: { at: (point: Vec2) => Vec2; turn: number; top: number; doorway: number[] },
): void => {
    const { size, random } = context;
    for (const along of [3.5, 11.5].filter((along) => along < doorway[0] - 1 || along > doorway[1] + 1)) {
        addArmchair(context, {
            position: at([14.6, along]),
            turns: turnsToward(polar([0, 0], turn + Math.PI, 1)),
            pose: askew(random, 0.4),
            elevation: top,
        });
    }
    addChandelier(context, at([9.5, 11.5]), context.ceilingHeight - 3, 1.1);
    addChandelier(context, at([9, 3.6]), context.ceilingHeight - 2.4, 0.7);
    let groups = 0;
    for (let attempt = 0; attempt < 16 && groups < 2; attempt++) {
        if (seatingGroup(context, [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)])) groups++;
    }
    if (random.chance(0.5)) addArtwork(context, random, random.chance(0.3) ? 'large' : 'small');
    if (random.chance(0.4)) furnishFreely(context, random, 'lobby', 1);
};

/** Guest floors: corridors that turn and jog to meet the stairs, rooms in rows, nearly every door shut. */
const guestPlan: PlanStyle = {
    layouts: { spine: 4, ring: 1 },
    corridorWidth: [1.6, 2.1],
    roomWidth: [3.4, 4.6],
    roomDepth: 5.5,
    hall: 0.04,
    door: { width: 0.95, height: 2.15 },
    locked: 0.6,
    connecting: 0.05,
    core: { sealed: 3, rooms: 1 },
};

/**
 * A guest room that is not the ordinary one: a bunk room for a family, a suite with a sofa and a wardrobe, a
 * study with a desk and shelves where no one slept. Returns whether it furnished the room.
 */
const furnishOtherGuestRoom = (context: ChunkContext, room: PlanRoom, back: Side): boolean => {
    const { random } = context;
    const kind = random.weighted({ bunk: 1, suite: 1.4, study: 0.9, twin: 1.2 });
    const [left, right] = sideWallsOf(back);
    if (kind === 'bunk') {
        const bunk = claimAgainstRoomWall(context, room.rect, left, [1.2, 2.2], 1.1, random.range(-0.5, 0.5));
        const other = claimAgainstRoomWall(context, room.rect, right, [1.2, 2.2], 1.1, random.range(-0.5, 0.5));
        if (bunk) addBunkBed(context, bunk);
        if (other && random.chance(0.6)) addBunkBed(context, other);
        return Boolean(bunk);
    }
    if (kind === 'twin') {
        const first = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15, -0.9);
        const second = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15, 0.9);
        if (first) addBed(context, first, 'quilt');
        if (second) addBed(context, second, 'quilt');
        return Boolean(first || second);
    }
    if (kind === 'suite') {
        const bed = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15, random.range(-0.3, 0.3));
        if (bed) addBed(context, bed);
        const sofa = claimAgainstRoomWall(context, room.rect, left, [1.8, 0.9], 0.5, random.range(-0.4, 0.4));
        if (sofa) addSofa(context, sofa, random.pick(['velvet', 'grandVelvetGreen', 'damask'] as const), 1.8);
        const wardrobe = claimAgainstRoomWall(context, room.rect, right, [1.2, 0.7], 0.4, random.range(-0.4, 0.4));
        if (wardrobe) addWardrobe(context, wardrobe, 'grandOak');
        return Boolean(bed || sofa || wardrobe);
    }
    const desk = claimAgainstRoomWall(context, room.rect, back, [1.5, 0.75], 1.2, random.range(-0.4, 0.4));
    if (desk) addDesk(context, desk);
    const shelves = claimAgainstRoomWall(context, room.rect, left, [1.2, 0.5], 0.3, random.range(-0.4, 0.4));
    if (shelves) addBookcase(context, shelves, 1.2, 'grandOak');
    const chair = claimAgainstRoomWall(context, room.rect, right, [0.9, 0.9], 0.5, random.range(-0.4, 0.4));
    if (chair) addArmchair(context, nudged(random, chair, 0.4, 0.05));
    return Boolean(desk || shelves);
};

/**
 * The bed against the back wall with a lamp by it, sometimes a trolley left behind; in about a third of
 * them a bathroom of its own, walled off by the door, and a desk, a wardrobe and a television. The doors it
 * walls in are added to `bathroomDoors`, to hang once everything stands. Returns the lights it gave.
 */
const furnishGuestRoom = (
    context: ChunkContext,
    room: PlanRoom,
    lampsLeft: number,
    bathroomDoors: (() => void)[],
): number => {
    const { random } = context;
    const stay = random.chance(0.6)
        ? furnishStay(context, siteOfPlanRoom(room), {
              ensuite: 'required',
              lights: Math.min(lampsLeft, 2),
              windows: true,
          })
        : null;
    if (stay) {
        bathroomDoors.push(stay.hangDoors);
        return stay.lights;
    }
    const back = backWallOf(room);
    if (random.chance(0.3) && furnishOtherGuestRoom(context, room, back)) return 0;
    const shift = random.range(-0.4, 0.4);
    const bed = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15, shift);
    if (!bed) return 0;
    addBed(context, bed);
    // The stands go either side of the bed wherever it was shifted, close in by its edge, square to the wall.
    const side = random.pick([-1, 1]);
    const besideBed = (sign: number) => shift + sign * 1.17;
    const stand = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 0.35, besideBed(side));
    const lit = lampsLeft > 0 && random.chance(0.6);
    if (stand) addLampTable(context, nudged(random, stand, 0.1), lit);
    // A second stand across the bed, or a chair set where a guest would sit to take their shoes off.
    if (random.chance(0.35)) {
        const other = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 0.35, besideBed(-side));
        if (other) addLampTable(context, nudged(random, other, 0.1), false);
    }
    if (random.chance(0.28)) {
        const seat = claimAgainstRoomWall(
            context,
            room.rect,
            random.pick(sideWallsOf(back)),
            [0.9, 0.9],
            0.5,
            random.range(-0.8, 0.8),
        );
        if (seat) {
            if (random.chance(0.6)) addArmchair(context, nudged(random, seat, 0.5, 0.05));
            else addGiltChair(context, nudged(random, seat, 0.6, 0.05));
        }
    }
    if (random.chance(0.16)) {
        const cart = claimAgainstRoomWall(context, room.rect, oppositeSide[back], [1.1, 0.7], 0.5, random.range(-1, 1));
        if (cart)
            if (random.chance(0.4)) addServiceTrolley(context, nudged(random, cart, 0.5, 0.1));
            else addLuggageCart(context, nudged(random, cart, 0.5, 0.1));
    }
    if (random.chance(0.14)) {
        const tray = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[back],
            [0.6, 0.45],
            0.4,
            random.range(-1.5, 1.5),
        );
        if (tray) addRoomTray(context, nudged(random, tray, 0.5));
    }
    if (random.chance(0.7))
        furnishAgainstWall(
            context,
            random,
            room.rect,
            random.pick(sideWallsOf(back)),
            'guestRoom',
            random.range(-0.8, 0.8),
        );
    if (random.chance(0.45)) {
        const subject = random.pick(paintingSubjects);
        const width = random.range(0.7, 1.1);
        addRoomWallPanel(
            context,
            room,
            back,
            width,
            [1.5, 1.5 + width / paintingAspect[subject]],
            paintingMaterials[subject],
            'gold',
        );
    }
    return stand && lit ? 1 : 0;
};

/** An ice machine humming in an alcove off the corridor. */
const fillAlcoves = (context: ChunkContext, plan: FloorPlan): number => {
    let lights = 0;
    for (const alcove of plan.alcoves) {
        const [wide, deep] = [alcove.x1 - alcove.x0, alcove.z1 - alcove.z0];
        if (Math.min(wide, deep) < 0.9 || lights > 1 || !context.random.chance(0.5)) continue;
        const centre: Vec2 = [(alcove.x0 + alcove.x1) / 2, (alcove.z0 + alcove.z1) / 2];
        const facing = wide >= deep ? (alcove.z0 < 0.5 ? 0 : 2) : alcove.x0 < 0.5 ? 1 : 3;
        addVendingMachine(context, { position: centre, turns: facing }, 'plasticWhite');
        lights++;
    }
    return lights;
};

/**
 * A guest floor as built: the corridor turning to meet each stair and lift, a runner down it, brass lights,
 * rows of numbered rooms behind doors that are almost all shut, a bed and a lamp in the few that are not, and
 * in some of those a bathroom of their own.
 */
const hotelWing: Archetype = {
    zone: 'hotel',
    label: 'Guest wing',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const plan = layFloorPlan(context, guestPlan);
        // The open rooms' doors are real ones, hung once the rooms are furnished.
        buildFloorPlan(context, plan, { leaf: 'woodPanel', casing: 'doorFrame', leafOpen: 0, fireDoors: 10 });
        dressCore(context, plan, 'brass');
        lowerCorridors(context, plan);
        layRunners(context, plan);
        const used = lightPlan(context, plan, {
            spacing: 4,
            odds: { flickering: 0.04, dead: 0.1 },
            budget: 14,
            soffit: true,
            corridor: (point, _axis, state) => {
                if (state !== 'dead') addFlushLight(context, point, state === 'flickering' ? 4 : 6);
            },
            reach: 0,
            room: (room, state) => {
                if (state !== 'dead') addFlushLight(context, roomCentre(room), 5);
            },
            roomOdds: 0.5,
        });
        let lampsLeft = 22 - used - fillAlcoves(context, plan);
        const bathroomDoors: (() => void)[] = [];
        for (const room of openRooms(plan)) lampsLeft -= furnishGuestRoom(context, room, lampsLeft, bathroomDoors);
        hangGuestDoors(context, plan);
        for (const hang of bathroomDoors) hang();
    },
};

/** Seating groups out on a ballroom's floor, statues standing round it, now and then a piano or a clock. */
const furnishBallroom = (context: ChunkContext): void => {
    const { random, size } = context;
    let groups = 0;
    const wanted = random.pick([0, 1, 2, 2, 3]);
    for (let attempt = 0; attempt < 14 && groups < wanted; attempt++) {
        if (seatingGroup(context, [random.range(3, size - 3), random.range(3, size - 3)])) groups++;
    }
    // A bench or two against the walls where the wallflowers sat, a trolley of glasses left standing.
    for (let bench = 0; bench < random.integer(0, 2); bench++) {
        const length = random.pick([1.6, 2, 2.4]);
        const placement = againstAWall(context, random, [length + 0.1, 0.65], 0.5);
        if (placement) addBanquette(context, nudged(random, placement, 0.03), length);
    }
    if (random.chance(0.35)) {
        const position = claimFreeSpot(context, random, [1, 0.7], { clearance: 0.4, margin: 1.5 });
        if (position) addServiceTrolley(context, anyWay(random, position));
    }
    // Gilt chairs in a row along a wall, facing the floor, a few gone from it; and two or three left where
    // the last dance ended, one now and then on its side.
    const row = random.integer(4, 9);
    const along = againstAWall(context, random, [row * 0.6, 0.55], 0.4);
    if (along) {
        const step = rotated([0.6, 0], along.turns);
        for (let chair = 0; chair < row; chair++) {
            if (!random.chance(0.8)) continue;
            const offset = chair - (row - 1) / 2;
            const position: Vec2 = [along.position[0] + step[0] * offset, along.position[1] + step[1] * offset];
            addGiltChair(context, nudged(random, { ...along, position }, 0.08, 0.04));
        }
    }
    for (let chair = 0; chair < random.integer(1, 3); chair++) {
        const position = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.4, margin: 1.5 });
        if (!position) break;

        addGiltChair(context, anyWay(random, position), chair === 0 && random.chance(0.4));
    }
    linePlinths(context, random, random.integer(0, 3));
    if (random.chance(0.35)) furnishFreely(context, random, 'lobby', 1);
};

/** A prop's own `[x, z]` offset as it lies in the chunk once the prop is turned `turns` quarter turns. */
const rotated = ([x, z]: Vec2, turns: number): Vec2 => {
    const angle = (turns * Math.PI) / 2;
    return [x * Math.cos(angle) + z * Math.sin(angle), -x * Math.sin(angle) + z * Math.cos(angle)];
};

/** Doors to rooms off the gallery, shut, along the walls it runs past, clear of a real doorway onto it. */
const galleryDoors = (context: ChunkContext, side: Side, height: number): void => {
    const span = openSpanOf(context.info.edges[side].shape);
    for (let along = 2.2; along < context.size - 2; along += context.random.range(3, 4.2)) {
        if (span && along + 0.5 > span[0] - 0.4 && along - 0.5 < span[1] + 0.4) continue;
        addWallPanel(context, side, [along - 0.5, along + 0.5], [height, height + 2.15], 'woodPanel', 'doorFrame');
    }
};

/** Lights flush under a ballroom's gallery, its underside `soffit` up, and chandeliers over its well. */
const lightBallroom = (
    context: ChunkContext,
    gallery: { well: Rect; strips: { side: Side; rect: Rect }[] },
    soffit: number,
) => {
    const under = soffit - context.ceilingHeight;
    let lights = 0;
    for (const { side, rect } of gallery.strips) {
        const alongX = side === 'n' || side === 's';
        const [a0, a1] = alongX ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const across = alongX ? (rect.z0 + rect.z1) / 2 : (rect.x0 + rect.x1) / 2;
        for (let along = a0 + 2; along < a1 - 1.5 && lights < 12; along += 4) {
            const point: Vec2 = alongX ? [along, across] : [across, along];
            context.withFrame({ position: [0, 0], turns: 0, elevation: under }, () => addFlushLight(context, point, 5));
            lights++;
        }
    }
    const { well } = gallery;
    const middle = rectCenter(well);
    addChandelier(context, middle, context.ceilingHeight - 2.2, 1.2);
    const alongX = well.x1 - well.x0 >= well.z1 - well.z0;
    for (const sign of [-1, 1]) {
        const offset = (alongX ? well.x1 - well.x0 : well.z1 - well.z0) / 4;
        addChandelier(
            context,
            alongX ? [middle[0] + sign * offset, middle[1]] : [middle[0], middle[1] + sign * offset],
            context.ceilingHeight - 1.8,
            0.7,
        );
    }
};

/**
 * A ballroom two storeys high, a gallery round three or four of its walls on piers, a stair doubling back
 * up to it, shut doors all along the gallery and one open onto the floor above, and chandeliers over the
 * empty floor. It stands only below a floor a storey up, which its gallery meets.
 */
const ballroomGallery: Archetype = {
    zone: 'hotel',
    label: 'Ballroom gallery',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { random } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(7.6, raisedCeiling(context, 3.6)));
        const [height, thickness, depth] = [target.level, 0.45, random.range(2.4, 3)];
        const { onGallery, others } = planGalleryClimb(context, height, depth, thickness);
        const chosen = [...onGallery, ...random.shuffle(others).slice(0, random.integer(1, 3))];
        const gallery =
            chosen.length > 0 &&
            addGalleryRound(context, {
                sides: chosen,
                height,
                depth,
                thickness,
                floor: 'hotelCarpet',
                fascia: 'woodPanel',
                underside: 'hotelCeiling',
                guard: stairLookFor(context).guard,
                stair: { width: 1.3, ...stairOf(stairLookFor(context)), guard: stairLookFor(context).guard },
                piers: { material: 'marbleWhite', half: 0.22, spacing: 3.6 },
            });
        if (!gallery) {
            climbTo(context, onGallery);
            lobby.build(context);
            return;
        }
        for (const side of chosen) galleryDoors(context, side, height);
        lightBallroom(context, gallery, height - thickness);
        furnishBallroom(context);
    },
};

export const hotelArchetypes = {
    hotelCorridor,
    lobby,
    spiralGallery,
    hotelWing,
    ballroomGallery,
    diningRoom,
    ...hotelRoomArchetypes,
    ...hotelStayArchetypes,
    ...hotelSuiteArchetypes,
} satisfies Record<string, Archetype>;
