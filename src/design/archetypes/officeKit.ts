import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeLength } from '../../construction/edgeFrame';
import { leftDoor, type RoomDoorLook } from '../../construction/elements/doors';
import { addTroffer, addTubeLight, trofferReach, tubeReach } from '../../construction/elements/lighting';
import {
    buildFloorPlan,
    type FloorPlan,
    hangPlanDoors,
    layFloorPlan,
    openRooms,
    type PlanDoor,
    type PlanRoom,
    type PlanStyle,
    planCell,
    roomCentre,
    spaces,
} from '../../construction/floorPlan';
import { addCoatStand, addDiningTable, addTelevision } from '../../construction/props/homeProps';
import {
    addBoxStack,
    addConferenceTable,
    addDesk,
    addFilingCabinet,
    addMailTrolley,
    addOfficeChair,
    addPaperSpill,
    addPhotocopier,
    addReceptionCounter,
    addRoundTable,
    addWaitingBench,
    addWasteBin,
    addWaterCooler,
} from '../../construction/props/officeProps';
import { addWashstand } from '../../construction/props/serviceProps';
import { addPlant } from '../../construction/props/spaProps';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import type { MaterialKey } from '../../materials/materialCatalog';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { onAxis } from '../../shared/geometry';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectAround } from '../../shared/rect';
import type { Axis, PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide } from '../../types/world';
import { paintingSubjects } from '../artworks';
import { wingRandom } from '../moods';
import { rankOf } from './grandKit';
import {
    addRoomWallPanel,
    alongRoomWall,
    backWallOf,
    doorApproaches,
    freeInRoom,
    halfMetres,
    lightPlan,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    type AxisFrame,
    anyWay,
    axisFrame,
    claimAgainstRoomWall,
    nudged,
    preferredAxis,
    randomTurns,
    turnedAround,
} from './recipes';

/** What the offices share: the furnishing of the rooms off a floor, their light and doors, and one room set among them. */

/**
 * An office's door as the last one out left it: a veneered door with a slit of glass, now and then all
 * glass, shut less often than not.
 */
export const officeDoor = (random: SeededRandom, glass = 0) =>
    leftDoor(random, random.chance(glass) ? 'glass' : 'flush', { shut: 3.5, ajar: 2.5, open: 4 });

/** A chair as its last sitter left it: turned a quarter either way now and then, pushed out a little. */
export const swivelled = (random: SeededRandom, chair: PropPlacement): PropPlacement =>
    nudged(random, chair, random.chance(0.3) ? 1.2 : 0.4, 0.12);

/** A desk or two against the back wall, a chair at each, and, more often than not, a cabinet. */
const deskAndCabinet = (context: ChunkContext, room: PlanRoom, desks: number): void => {
    const { random } = context;
    const back = backWallOf(room);
    const wall = edgeLength(room.interior, back);
    const pair = desks > 1 && wall >= 3.6;
    const shift = random.range(-0.6, 0.6);
    for (let desk = 0; desk < (pair ? 2 : 1); desk++) {
        const offset = pair ? (desk ? 0.85 : -0.85) : shift;
        const length = random.pick([1.3, 1.5, 1.5, 1.7]);
        const placed = claimAgainstRoomWall(context, room.rect, back, [length, 0.75], 1.2, offset);
        if (!placed) continue;
        addDesk(context, placed, length);
        const chair = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 1.9, offset);
        if (chair && random.chance(0.8)) addOfficeChair(context, swivelled(random, turnedAround(chair)));
    }
    const side = random.pick([back, oppositeSide[back]]);
    const cabinet = claimAgainstRoomWall(context, room.rect, side, [0.46, 0.63], 0.32, random.range(-1.2, 1.2));
    if (cabinet && random.chance(0.6)) addFilingCabinet(context, cabinet);
    const second = claimAgainstRoomWall(context, room.rect, side, [0.46, 0.63], 0.32, random.range(-1.2, 1.2));
    if (second && random.chance(0.3)) addFilingCabinet(context, second);
};

/** A round table with its chairs where a small room has space for one: the room people were told to meet in. */
const roundMeeting = (context: ChunkContext, room: PlanRoom): boolean => {
    const { random } = context;
    const radius = random.range(0.5, 0.7);
    const reach = radius + 0.95;
    const centre = roomCentre(room);
    if (!freeInRoom(room, centre, [reach, reach]) || !context.placement.claim(rectAround(centre, reach))) return false;
    addRoundTable(context, nudged(random, { position: centre, turns: 0 }, 0.5), radius, random.integer(3, 5));
    return true;
};

/** A counter against the back wall, a bench of seats along a side one, a plant, a trolley: where visitors were kept waiting. */
const waitingRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const { random } = context;
    const back = backWallOf(room);
    const length = random.range(2, 2.8);
    const counter = claimAgainstRoomWall(context, room.rect, back, [length, 1.12], 0.62, random.range(-0.3, 0.3));
    if (!counter) return false;

    addReceptionCounter(context, counter, length);
    const side = random.pick(roomSides(room).long.filter((each) => each !== back));
    const bench = side && claimAgainstRoomWall(context, room.rect, side, [1.6, 0.45], 0.3, random.range(-0.4, 0.8));
    if (bench) addWaitingBench(context, bench, random.integer(2, 4));
    const corner = claimAgainstRoomWall(
        context,
        room.rect,
        oppositeSide[back],
        [0.6, 0.6],
        0.4,
        random.range(-1.2, 1.2),
    );
    if (corner) random.pick([addPlant, addWasteBin, addMailTrolley, addWaterCooler] as const)(context, corner);
    return true;
};

/** Where the copying was done: a copier against the wall, cabinets, boxes of paper, a bin, a trolley. */
const copyRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const copier = claimAgainstRoomWall(context, room.rect, back, [0.9, 0.9], 0.45, random.range(-0.8, 0.8));
    if (copier) addPhotocopier(context, nudged(random, copier, 0.05));
    for (const side of random.shuffle([...roomSides(room).long]).slice(0, 2)) {
        const cabinet = claimAgainstRoomWall(context, room.rect, side, [0.46, 0.63], 0.32, random.range(-1.2, 1.2));
        if (cabinet && random.chance(0.7)) addFilingCabinet(context, cabinet);
    }
    const { interior } = room;
    for (let attempt = 0; attempt < 4; attempt++) {
        const position: Vec2 = [
            random.range(interior.x0 + 0.6, interior.x1 - 0.6),
            random.range(interior.z0 + 0.6, interior.z1 - 0.6),
        ];
        if (
            !random.chance(0.5) ||
            !freeInRoom(room, position, [0.5, 0.5]) ||
            !context.placement.claim(rectAround(position, 0.5))
        )
            continue;
        random.pick([
            (inner: ChunkContext, spot: PropPlacement) => addBoxStack(inner, spot, false),
            addMailTrolley,
            addWasteBin,
            addPaperSpill,
        ] as const)(context, anyWay(random, position));
    }
};

/** A framed picture on the wall opposite the desk, now and then. */
const hangPicture = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    if (!random.chance(0.22)) return;

    const subject = random.pick(paintingSubjects);
    const width = random.range(0.6, 1);
    addRoomWallPanel(
        context,
        room,
        oppositeSide[backWallOf(room)],
        width,
        [1.35, 1.35 + width / paintingAspect[subject]],
        paintingMaterials[subject],
        'metalDark',
    );
};

/** A few more things in a room: boxes, a cooler, a plant, a bin, a spill of paper. */
export const strayThings = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    for (let attempt = 0; attempt < 3; attempt++) {
        const position: Vec2 = [
            random.range(interior.x0 + 0.4, interior.x1 - 0.4),
            random.range(interior.z0 + 0.4, interior.z1 - 0.4),
        ];
        if (
            random.chance(0.4) &&
            freeInRoom(room, position, [0.3, 0.3]) &&
            context.placement.claim(rectAround(position, 0.32))
        )
            random.pick([
                (inner: ChunkContext, spot: PropPlacement) => addBoxStack(inner, spot, false),
                addWaterCooler,
                addPlant,
                addWasteBin,
                addPaperSpill,
                addMailTrolley,
            ] as const)(context, {
                position,
                turns: randomTurns(random),
                pose: { yaw: random.range(-Math.PI / 2, Math.PI / 2) },
            });
    }
};

/**
 * Where a long table running along `axis` stands in a room `short` metres across: its middle, or where that would leave no
 * way past on either side, against the wall away from the door.
 */
const besideTheWay = (room: PlanRoom, axis: Axis, short: number): Vec2 => {
    const [x, z] = roomCentre(room);
    if (short >= tableAcross + 2 * wayPast) return [x, z];

    const aside = (short - tableAcross) / 2 - 0.1;
    const away = room.front === 's' || room.front === 'e' ? -aside : aside;
    return axis === 'x' ? [x, z + away] : [x + away, z];
};

/** How far across a long table reaches with its chairs drawn out, and the way past it that a body needs, in metres. */
const [tableAcross, wayPast] = [2.6, 0.75];

/**
 * What an office behind its door held: a desk or two with chairs and cabinets, a table to meet at, a counter
 * and a bench for waiting, a copier and boxes of paper; a long table in a big room; now and then nothing at all.
 */
export const furnishOffice = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    const [wide, deep] = [interior.x1 - interior.x0, interior.z1 - interior.z0];
    const { short, long } = roomShape(room);
    const length = Math.min(Math.max(wide, deep) - 2.6, 5.4);
    if (wide * deep > 24 && length >= 2.4 && random.chance(0.6)) {
        const alongX = wide >= deep;
        const half: Vec2 = alongX ? [length / 2 + 0.7, 1.3] : [1.3, length / 2 + 0.7];
        const centre = besideTheWay(room, alongX ? 'x' : 'z', short);
        if (freeInRoom(room, centre, half) && context.placement.claim(rectAround(centre, half[0], half[1])))
            addConferenceTable(context, { position: centre, turns: alongX ? 0 : 1 }, length);
        return;
    }
    const kind = random.weighted({
        desk: 5,
        shared: short >= 3.6 ? 1.6 : 0,
        round: short >= 3.4 && long >= 3.8 ? 1.2 : 0,
        waiting: short >= 2.8 && long >= 4 ? 1 : 0,
        copy: short >= 2.4 ? 1 : 0,
        bare: 0.8,
    });
    if (kind === 'round' && !roundMeeting(context, room)) deskAndCabinet(context, room, 1);
    else if (kind === 'waiting' && !waitingRoom(context, room)) deskAndCabinet(context, room, 1);
    else if (kind === 'copy') copyRoom(context, room);
    else if (kind === 'desk' || kind === 'shared') deskAndCabinet(context, room, kind === 'shared' ? 2 : 1);
    hangPicture(context, room);
    strayThings(context, room);
};

export const lightOfficePlan = (context: ChunkContext, plan: FloorPlan, budget: number, kind: 'troffer' | 'tube') => {
    const fixture = kind === 'troffer' ? addTroffer : addTubeLight;
    lightPlan(context, plan, {
        spacing: 3.6,
        odds: { flickering: 0.08, dead: 0.12 },
        budget,
        soffit: true,
        corridor: (point, axis, state) => fixture(context, point, axis, state),
        reach: kind === 'troffer' ? trofferReach : tubeReach,
        room: (room, state) => {
            const { interior } = room;
            const axis = interior.x1 - interior.x0 >= interior.z1 - interior.z0 ? 'x' : 'z';
            fixture(context, roomCentre(room), axis, state);
        },
    });
};

/** Rooms along an open-plan floor: meeting rooms, offices, a kitchenette, a room of files. */
export const sideRoomPlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.8, 2.2],
    roomWidth: [2.8, 5.2],
    roomDepth: 5,
    hall: 0.06,
    door: { width: 0.95, height: 2.1 },
    locked: 0.1,
    connecting: 0.1,
};

/**
 * What lies round a floor's one great room: mostly solid, as the shafts, risers and stores of a real floor are, and
 * now and then an office. A ring of furnished offices costs a frame more than the room it stands round.
 */
const coreRoundRoomPlan: PlanStyle = { ...sideRoomPlan, solid: 0.85 };

/** Where a table for a meeting stands down the middle of `room`, and how long it is, with the floor round it claimed. */
export const claimMeetingTable = (
    context: ChunkContext,
    room: PlanRoom,
): { length: number; placement: PropPlacement } | undefined => {
    const { long, axis } = roomShape(room);
    const length = Math.min(long - 2.6, 4.8);
    if (length < 1.8) return undefined;

    const half = onAxis(axis, length / 2 + 0.7, 1.3);
    const position = roomCentre(room);
    if (!freeInRoom(room, position, half) || !context.placement.claim(rectAround(position, half[0], half[1])))
        return undefined;

    return { length, placement: { position, turns: axis === 'x' ? 0 : 1 } };
};

/** A conference table down the middle of `room`, chairs round it. False where none fits. */
const meetingRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const table = claimMeetingTable(context, room);
    if (table) addConferenceTable(context, table.placement, table.length);
    return !!table;
};

/** A counter with a sink against the back wall, a water cooler, a table for lunch where it fits. */
const kitchenette = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const wall = edgeLength(room.interior, back);
    const length = Math.min(2.7, wall - 0.8);
    const counter = length >= 1.4 && claimAgainstRoomWall(context, room.rect, back, [length, 0.6], 0);
    if (counter) addWashstand(context, counter, length);
    const side = random.pick(roomSides(room).long.filter((each) => each !== back));
    const cooler = side && claimAgainstRoomWall(context, room.rect, side, [0.45, 0.45], 0.25, random.range(-1, 1));
    if (cooler) addWaterCooler(context, cooler);
    const centre = roomCentre(room);
    const alongX = roomShape(room).axis === 'x';
    const footprint = alongX ? rectAround(centre, 1.3, 0.9) : rectAround(centre, 0.9, 1.3);
    if (freeInRoom(room, centre, alongX ? [1.3, 0.9] : [0.9, 1.3]) && context.placement.claim(footprint))
        addDiningTable(context, nudged(random, { position: centre, turns: alongX ? 1 : 0 }, 0.1), {
            seats: 4,
            material: 'laminate',
        });
};

/** Filing cabinets shoulder to shoulder down the walls, boxes on the floor. */
const fileRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    for (const side of [back, ...roomSides(room).long.filter((each) => each !== back)])
        alongRoomWall(
            context,
            room,
            side,
            0.5,
            [0.46, 0.63],
            (placement) => {
                if (random.chance(0.85)) addFilingCabinet(context, nudged(random, placement, 0.03));
            },
            0.32,
        );
    const { interior } = room;
    for (let attempt = 0; attempt < 4; attempt++) {
        const position: Vec2 = [
            random.range(interior.x0 + 0.8, interior.x1 - 0.8),
            random.range(interior.z0 + 0.8, interior.z1 - 0.8),
        ];
        if (freeInRoom(room, position, [0.75, 0.75]) && context.placement.claim(rectAround(position, 0.35)))
            addBoxStack(context, anyWay(random, position));
    }
};

/** A room off the open floor as one of the things an office keeps behind doors. */
export const furnishSideRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { short, long } = roomShape(room);
    const kind = context.random.weighted({
        meeting: long >= 4.2 && short >= 3 ? 2.5 : 0,
        round: long >= 3.8 && short >= 3.4 ? 1.2 : 0,
        office: 3,
        kitchen: short >= 2.6 && long >= 3 ? 1.2 : 0,
        files: 1.2,
        copy: short >= 2.4 ? 0.9 : 0,
        reception: long >= 4 && short >= 2.8 ? 0.8 : 0,
    });
    if (kind === 'meeting' && meetingRoom(context, room)) return;
    if (kind === 'round' && roundMeeting(context, room)) return;
    if (kind === 'reception' && waitingRoom(context, room)) return;
    if (kind === 'kitchen') kitchenette(context, room);
    else if (kind === 'files') fileRoom(context, room);
    else if (kind === 'copy') copyRoom(context, room);
    else furnishOffice(context, room);
};

/** A room of a set size with the floor's other offices laid round it. */
export type FloorRoom = { frame: AxisFrame; along: Vec2; across: Vec2; room: PlanRoom; plan: FloorPlan };

/** Where the corridors come into `hall`: the gaps in its walls, as doorways its furniture keeps clear of. */
const mouthsOf = (plan: FloorPlan, hall: Rect): PlanDoor[] => {
    const cells = Math.round((hall.x1 - hall.x0) / planCell);
    const deep = Math.round((hall.z1 - hall.z0) / planCell);
    const [i0, j0] = [Math.round(hall.x0 / planCell), Math.round(hall.z0 / planCell)];
    const mouths: PlanDoor[] = [];
    for (const [axis, at, count, from, spaceAt] of [
        ['x', hall.z0, cells, i0, (k: number) => plan.grid.at(i0 + k, j0 - 1)],
        ['x', hall.z1, cells, i0, (k: number) => plan.grid.at(i0 + k, j0 + deep)],
        ['z', hall.x0, deep, j0, (k: number) => plan.grid.at(i0 - 1, j0 + k)],
        ['z', hall.x1, deep, j0, (k: number) => plan.grid.at(i0 + cells, j0 + k)],
    ] as const) {
        let start = -1;
        for (let k = 0; k <= count; k++) {
            const isMouth = k < count && spaceAt(k) === spaces.corridor;
            if (isMouth && start < 0) start = k;
            if (isMouth || start < 0) continue;

            const span: Vec2 = [(from + start) * planCell, (from + k) * planCell];
            mouths.push({ axis, at, span, height: 2.4, spaces: [spaces.corridor, spaces.corridor], into: 1 });
            start = -1;
        }
    }
    return mouths;
};

/** What the building round a floor's one room is made of, and what `furnish` puts in the rooms beside it. */
export type FloorFinish = {
    leaf: 'flush' | 'metal';
    casing: MaterialKey;
    light: 'troffer' | 'tube';
    door: () => RoomDoorLook;
    furnish: (room: PlanRoom) => void;
};

const officeFinish = (context: ChunkContext): FloorFinish => ({
    leaf: 'flush',
    casing: 'doorFrame',
    light: 'troffer',
    door: () => officeDoor(context.random, 0.3),
    furnish: (room) => furnishSideRoom(context, room),
});

/**
 * One room `wide` by `long` metres, each drawn from its range, with corridors to it from the chunk's openings
 * and the building's core, with an office or two in it, over the rest of the floor. It takes a solid wall of the chunk for its long
 * side where there is one, so the day can come into it. `furnish` fills it before the offices round it.
 */
export const roomOnFloor = (
    context: ChunkContext,
    { wide, long }: { wide: Vec2; long: Vec2 },
    furnish: (floor: FloorRoom) => void,
    finish: FloorFinish = officeFinish(context),
): void => {
    const { random, size } = context;
    const frame = axisFrame(preferredAxis(context));
    const [width, length] = [halfMetres(context, wide), halfMetres(context, long)];
    const solid = frame.acrossSides.filter((side) => context.edgeKind(side) === 'wall');
    const against = solid.length > 0 ? random.pick(solid) : undefined;
    const left =
        against === frame.acrossSides[0]
            ? 0
            : against
              ? size - width
              : halfMetres(context, [3, Math.max(3, size - width - 3)]);
    const start = halfMetres(context, [3, Math.max(3, size - length - 3)]);
    const [along, across]: [Vec2, Vec2] = [
        [start, Math.min(size, start + length)],
        [left, left + width],
    ];
    const rect = frame.rect(along, across);
    const plan = layFloorPlan(context, coreRoundRoomPlan, { halls: [rect] });
    buildFloorPlan(context, plan, { leaf: finish.leaf, casing: finish.casing, leafOpen: 0 });
    const onEdge = (door: PlanDoor) =>
        door.axis === 'x'
            ? (door.at === rect.z0 || door.at === rect.z1) && door.span[0] >= rect.x0 && door.span[1] <= rect.x1
            : (door.at === rect.x0 || door.at === rect.x1) && door.span[0] >= rect.z0 && door.span[1] <= rect.z1;
    const room: PlanRoom = {
        id: 0,
        cells: {
            i0: rect.x0 / planCell,
            j0: rect.z0 / planCell,
            i1: rect.x1 / planCell,
            j1: rect.z1 / planCell,
        },
        rect,
        interior: expandRect(rect, -0.12),
        inner: false,
        locked: false,
        doors: [...plan.doors.filter(onEdge), ...mouthsOf(plan, rect)],
    };
    for (const approach of doorApproaches(room)) context.placement.reserve(approach);
    furnish({ frame, along, across, room, plan });
    lightOfficePlan(context, plan, 5, finish.light);
    for (const each of openRooms(plan)) finish.furnish(each);
    hangPlanDoors(context, plan, finish.door);
};

type OfficeLeaving = { count: number; half: Vec2; add: (context: ChunkContext, placement: PropPlacement) => void };

/** What was left standing on the floors of a stretch of offices when everyone went. */
const officeLeavings = {
    chairs: { count: 7, half: [0.4, 0.4], add: (context, placement) => addOfficeChair(context, placement) },
    coolers: { count: 5, half: [0.35, 0.35], add: addWaterCooler },
    cabinets: { count: 6, half: [0.35, 0.4], add: addFilingCabinet },
    boxes: { count: 5, half: [0.4, 0.4], add: (context, placement) => addBoxStack(context, placement, false) },
    coatStands: { count: 5, half: [0.35, 0.35], add: addCoatStand },
    televisions: { count: 4, half: [0.45, 0.4], add: (context, placement) => addTelevision(context, placement, true) },
    photocopiers: { count: 3, half: [0.65, 0.5], add: addPhotocopier },
} as const satisfies Record<string, OfficeLeaving>;

/**
 * The one thing left standing on an office floor, in a line and all alike, the same on every floor of the stretch:
 * chairs, water coolers, filing cabinets, boxes, coat stands, televisions left on, or photocopiers. In as many
 * stretches there is nothing at all.
 */
export const leftInOffice = (context: ChunkContext): void => {
    const idea = wingRandom(context.info, 'leftInOffice').weighted({
        nothing: 6,
        chairs: 1.5,
        coolers: 1,
        cabinets: 1,
        boxes: 1,
        coatStands: 0.8,
        televisions: 0.8,
        photocopiers: 0.7,
    });
    if (idea === 'nothing' || context.isSpokenFor) return;

    const { count, half, add } = officeLeavings[idea];
    if (rankOf(context, count, half, (placement) => add(context, placement), 0.7))
        context.addSight([context.size / 2, context.size / 2], 2);
};

/** An inner wall of a grid, by its ends and the pair of cells it stands between. */
export type MazeEdge = { from: Vec2; to: Vec2; cells: [number, number] };

/** Every inner wall of `count` by `count` cells, each `cell` metres across. */
export const cellWalls = (count: number, cell: number): MazeEdge[] => {
    const walls: MazeEdge[] = [];
    for (let i = 0; i < count; i++)
        for (let j = 0; j < count; j++) {
            const index = i * count + j;
            if (i < count - 1)
                walls.push({
                    from: [(i + 1) * cell, j * cell],
                    to: [(i + 1) * cell, (j + 1) * cell],
                    cells: [index, index + count],
                });
            if (j < count - 1)
                walls.push({
                    from: [i * cell, (j + 1) * cell],
                    to: [(i + 1) * cell, (j + 1) * cell],
                    cells: [index, index + 1],
                });
        }
    return walls;
};

/** Which of the cell walls a random tree of paths leaves standing between rooms: every cell stays reachable. */
export const treeOf = (random: SeededRandom, count: number, walls: MazeEdge[]): Set<MazeEdge> => {
    const parent = Array.from({ length: count * count }, (_, index) => index);
    const root = (cell: number): number => (parent[cell] === cell ? cell : (parent[cell] = root(parent[cell])));
    const tree = new Set<MazeEdge>();
    for (const wall of random.shuffle([...walls])) {
        const [a, b] = wall.cells.map(root);
        if (a === b) continue;

        parent[a] = b;
        tree.add(wall);
    }
    return tree;
};
