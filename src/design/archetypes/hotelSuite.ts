import type { ChunkContext } from '../../construction/ChunkContext';
import { leftDoor } from '../../construction/elements/doors';
import {
    buildFloorPlan,
    hangPlanDoors,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import {
    addArmchair,
    addBed,
    addChandelier,
    addFlushLight,
    addGiltChair,
    addLampTable,
    addUrn,
} from '../../construction/props/grandProps';
import { addBasin, addToilet } from '../../construction/props/guestProps';
import { addClawBath, addDesk, addFireplace, addRug, addSideboard } from '../../construction/props/homeFurniture';
import {
    addBookcase,
    addDresser,
    addDressForm,
    addFootstool,
    addSofa,
    addStandingMirror,
    addTrunk,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addCanopyFrame, addConsoleTable } from '../../construction/props/salonProps';
import { addShowerStall } from '../../construction/props/serviceProps';
import { addPlant } from '../../construction/props/spaProps';
import type { Archetype } from './archetype';
import { addHotelLamp, bathLookOf, starLookOf } from './hotelStarKit';
import {
    againstAnyWall,
    claimStanding,
    doorGaps,
    layRunners,
    privateDining,
    siteOfPlanRoom,
    skinWalls,
    stayFrame,
} from './hotelStayKit';
import { lightPlan } from './planRecipes';

/** A suite is a few big rooms through connecting doors, off a hall that runs to the chunk's openings. */
const suitePlan: PlanStyle = {
    layouts: { spine: 3, ring: 1 },
    corridorWidth: [1.8, 2.2],
    roomWidth: [4.5, 6.5],
    roomDepth: 6.5,
    hall: 0,
    door: { width: 1.1, height: 2.3 },
    locked: 0,
    connecting: 0.55,
    alignConnecting: true,
    core: { rooms: 1 },
};

type SuiteRole = 'salon' | 'bedroom' | 'dining' | 'study' | 'dressing' | 'bathroom';

/** The biggest rooms are the salon, the bedroom and the dining room; the smallest, the bathroom and the dressing room. */
const rolesOf = (rooms: readonly PlanRoom[]): Map<number, SuiteRole> => {
    const area = ({ interior }: PlanRoom) => (interior.x1 - interior.x0) * (interior.z1 - interior.z0);
    const bySize = [...rooms].sort((a, b) => area(b) - area(a));
    const last: SuiteRole[] = rooms.length >= 5 ? ['dressing', 'bathroom'] : rooms.length >= 3 ? ['bathroom'] : [];
    const first: SuiteRole[] = ['salon', 'bedroom', 'dining'];
    const roles = new Map<number, SuiteRole>();
    bySize.forEach((room, index) => {
        const fromEnd = bySize.length - 1 - index;
        roles.set(room.id, fromEnd < last.length ? last[fromEnd] : (first[index] ?? 'study'));
    });
    return roles;
};

/** A salon: a hearth on the far wall, a sofa and two armchairs about a rug, a console, an urn and a plant. */
const furnishSalon = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const { avoid } = site;
    const middle = frame.width / 2;
    const hearth = frame.against(context, 'back', middle, [1.8, 0.5], 0.1, avoid);
    if (hearth) addFireplace(context, hearth);
    const seatingAt = Math.max(2.4, frame.depth - 2.8);
    if (claimStanding(context, frame, [middle, seatingAt], [2.2, 1.3], avoid)) {
        addRug(context, { position: frame.point(middle, seatingAt), turns: frame.turns(0, 1) }, [3.4, 2.4]);
        const cover = random.pick(['velvet', 'grandVelvetGreen', 'grandVelvetBlue', 'damask'] as const);
        addSofa(context, { position: frame.point(middle, seatingAt - 0.85), turns: frame.turns(0, 1) }, cover, 2.2);
        for (const sign of random.shuffle([-1, 1]).slice(0, random.integer(1, 2)))
            addArmchair(context, {
                position: frame.point(middle + sign * 1.7, seatingAt + 0.4),
                turns: frame.turns(-sign, 0),
            });
        addLampTable(context, { position: frame.point(middle - 1.45, seatingAt - 0.85), turns: 0 }, true, true);
    }
    const console = againstAnyWall(context, frame, ['start', 'end'], [1.4, 0.4], 0.2, avoid);
    if (console) addConsoleTable(context, console, 1.4);
    const urn = againstAnyWall(context, frame, ['back', 'start', 'end'], [0.8, 0.8], 0.4, avoid);
    if (urn && random.chance(0.6)) addUrn(context, urn, 1.3);
    const plant = againstAnyWall(context, frame, ['back', 'start', 'end'], [0.6, 0.6], 0.3, avoid);
    if (plant) addPlant(context, plant, random.range(1.5, 2));
    if (random.chance(0.7)) addChandelier(context, roomCentre(room), context.ceilingHeight - 1, 0.6);
    else addFlushLight(context, roomCentre(room), 5);
};

/** A bedroom: a canopy bed in the middle of the far wall, tables either side, a trunk at its foot, a dresser and a wardrobe. */
const furnishSuiteBedroom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const { avoid } = site;
    const middle = frame.width / 2;
    const bed = frame.against(context, 'back', middle, [2.3, 2.6], 1.3, avoid);
    if (bed) {
        addCanopyFrame(context, bed, 1);
        addBed(context, bed, 'velvet');
        for (const sign of [-1, 1]) {
            const stand = frame.against(context, 'back', middle + sign * 1.55, [0.6, 0.6], 0.35, avoid);
            if (stand) addLampTable(context, stand, true, random.chance(0.6));
        }
        if (claimStanding(context, frame, [middle, frame.depth - 3.4], [0.7, 0.3], avoid))
            addTrunk(context, { position: frame.point(middle, frame.depth - 3.4), turns: frame.turns(0, 1) });
    }
    const wardrobe = againstAnyWall(context, frame, ['start', 'end'], [1.2, 0.62], 0.3, avoid);
    if (wardrobe) addWardrobe(context, wardrobe, 'grandOak');
    const dresser = againstAnyWall(context, frame, ['end', 'start'], [1.2, 0.55], 0.28, avoid);
    if (dresser) addDresser(context, dresser);
    const mirror = againstAnyWall(context, frame, ['start', 'end'], [0.7, 0.5], 0.25, avoid);
    if (mirror) addStandingMirror(context, mirror);
    const hearth = random.chance(0.4) ? againstAnyWall(context, frame, ['start', 'end'], [1.8, 0.5], 0.1, avoid) : null;
    if (hearth) addFireplace(context, hearth);
    addFlushLight(context, roomCentre(room), 4);
};

/** A dressing room: wardrobes along the far wall, a long mirror, a dress form and an ottoman on a rug. */
const furnishDressing = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide);
    const { avoid } = site;
    for (const offset of [0, -1.3, 1.3]) {
        const wardrobe = frame.against(context, 'back', frame.width / 2 + offset, [1.2, 0.62], 0.3, avoid);
        if (wardrobe) addWardrobe(context, wardrobe, 'grandOak');
    }
    for (const wall of ['start', 'end'] as const) {
        const piece = againstAnyWall(context, frame, [wall], [0.7, 0.5], 0.25, avoid);
        if (piece) addStandingMirror(context, piece);
    }
    const middle: [number, number] = [frame.width / 2, frame.depth * 0.5];
    if (claimStanding(context, frame, middle, [0.7, 0.5], avoid)) {
        addRug(context, { position: frame.point(...middle), turns: 0 }, [1.8, 1.2]);
        addFootstool(context, { position: frame.point(...middle), turns: random.pick([0, 1, 2, 3]) });
    }
    const form = againstAnyWall(context, frame, ['start', 'end'], [0.6, 0.6], 0.3, avoid);
    if (form) addDressForm(context, form);
    addFlushLight(context, roomCentre(room), 5);
};

/** A study: a desk and chair, bookcases floor to ceiling and a reading chair by the lamp. */
const furnishStudy = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const { avoid } = site;
    const desk = frame.against(context, 'back', frame.width / 2, [1.5, 0.75], 0.33, avoid);
    if (desk) {
        addDesk(context, desk, 'grandOak');
        const chair = frame.point(frame.width / 2, frame.depth - 1);
        if (claimStanding(context, frame, [frame.width / 2, frame.depth - 1], [0.3, 0.3], avoid))
            addGiltChair(context, { position: chair, turns: frame.turns(0, -1) });
    }
    for (const wall of ['start', 'end'] as const)
        for (const at of [0.5]) {
            const shelves = frame.against(context, wall, frame.depth * at, [1.2, 0.5], 0.3, avoid);
            if (shelves) addBookcase(context, shelves, 1.2, 'grandOak');
        }
    const seat = againstAnyWall(context, frame, ['start', 'end', 'front'], [0.9, 0.9], 0.45, avoid);
    if (seat && random.chance(0.6)) addArmchair(context, seat);
    addFlushLight(context, roomCentre(room), 4);
};

/** A marble bathroom: a free-standing tub in the middle, two basins under mirrors, a shower, a toilet. */
const furnishMarbleBath = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide, random.chance(0.5));
    const { avoid } = site;
    const marble = {
        floor: random.pick(['marbleChecker', 'marbleWhite'] as const),
        wall: random.pick(['marbleWhite', 'marbleBlack'] as const),
    };
    // Any suite has marble but one in a hotel fallen as low as that; the best have their storey's own.
    const { stars } = starLookOf(context);
    const { fittings, ...own } = bathLookOf(context);
    const { floor, wall } = stars === 3 || stars === 4 ? marble : own;
    context.mesh.level(floor, site.clear, 0.006);
    skinWalls(context, site.clear, wall, 2.3, doorGaps(room));
    const lengthwise = frame.width > frame.depth;
    const centre: [number, number] = [frame.width / 2, frame.depth / 2];
    if (claimStanding(context, frame, centre, lengthwise ? [1, 0.5] : [0.5, 1], avoid))
        addClawBath(context, {
            position: frame.point(...centre),
            turns: lengthwise ? frame.turns(1, 0) : frame.turns(0, 1),
        });
    const walls = random.shuffle(['back', 'start', 'end'] as const);
    for (let basin = 0; basin < 2; basin++) {
        const placement = againstAnyWall(context, frame, walls, [0.6, 0.5], 0, avoid);
        if (placement) addBasin(context, placement, undefined, fittings);
    }
    const shower = againstAnyWall(context, frame, walls, [1.3, 1.3], 0.1, avoid);
    if (shower) addShowerStall(context, shower, 1.2);
    const toilet = againstAnyWall(context, frame, walls, [0.45, 0.66], 0, avoid);
    if (toilet) addToilet(context, toilet, fittings);
    addFlushLight(context, roomCentre(room), 4);
};

/** The dining room: a long table laid for eight under a chandelier, a sideboard with a urn on it. */
const furnishSuiteDining = (context: ChunkContext, room: PlanRoom): void => {
    const site = siteOfPlanRoom(room);
    const frame = stayFrame(site.clear, site.doorSide);
    privateDining(context, room);
    const sideboard = againstAnyWall(context, frame, ['back', 'start', 'end'], [1.6, 0.5], 0.25, site.avoid);
    if (sideboard) addSideboard(context, sideboard);
};

const furnishers = {
    salon: furnishSalon,
    bedroom: furnishSuiteBedroom,
    dining: furnishSuiteDining,
    study: furnishStudy,
    dressing: furnishDressing,
    bathroom: furnishMarbleBath,
} satisfies Record<SuiteRole, (context: ChunkContext, room: PlanRoom) => void>;

/**
 * The grand suite: a hall to the chunk's openings and, off it and through connecting doors, a salon with a
 * hearth and a sofa and armchairs about a rug, a dining room laid for eight, a bedroom with a canopy bed, a
 * dressing room of wardrobes and a marble bathroom with a free-standing tub. Every door stands mostly open.
 */
const grandSuite: Archetype = {
    zone: 'hotel',
    label: 'Grand suite',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { random } = context;
        const plan = layFloorPlan(context, suitePlan);
        buildFloorPlan(context, plan, { leaf: 'panel', casing: 'doorFrame', leafOpen: 0 });
        const { door, runner } = starLookOf(context);
        if (runner) layRunners(context, plan, runner);
        lightPlan(context, plan, {
            spacing: 4,
            odds: { flickering: 0.03, dead: 0.06 },
            budget: 6,
            corridor: (point, axis, state) => addHotelLamp(context, point, axis, state),
            reach: 0,
        });
        const open = openRooms(plan);
        const roles = rolesOf(open);
        for (const room of open) furnishers[roles.get(room.id) ?? 'study'](context, room);
        hangPlanDoors(context, plan, () => ({
            ...leftDoor(random, door.style, { shut: 1, ajar: 3, open: 6 }),
            paint: door.paint,
        }));
    },
};

export const hotelSuiteArchetypes = { grandSuite } satisfies Record<string, Archetype>;
