import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addDesk, addLockerBank, addOfficeChair, addWaitingBench } from '../../construction/props/officeProps';
import {
    addChildTable,
    addClassroomBoard,
    addCoatPegs,
    addCubbies,
    addDrinkingFountain,
    addPlayRug,
    addSchoolCupboard,
    addToyBlocks,
    addTrophyCabinet,
    addWallBoard,
    addWallClock,
} from '../../construction/props/schoolProps';
import { addEasel, addRockingHorse } from '../../construction/props/sculptureProps';
import { expandRect, rectAround, rectCenter, rectContains } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { alongSolidWalls, maybeDaylight, scatter } from './grandKit';
import {
    alongWall,
    axisFrame,
    type CellularRoom,
    ceilingLightGrid,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
    preferredAxis,
    turnsToward,
} from './recipes';
import { claimClear, hangOnWall, roomWallFace } from './schoolKit';

/** The way from a room's middle towards its wall on each side. */
const towards: Record<Side, Vec2> = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

/** Whether an opening in the chunk's edge walls gives into `room`, so a way runs through it to the corridor. */
const isPassage = (context: ChunkContext, room: Rect): boolean =>
    sides.some((side) => {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) return false;

        const { size } = context;
        const onEdge = { n: room.z0 <= 0.01, s: room.z1 >= size - 0.01, w: room.x0 <= 0.01, e: room.x1 >= size - 0.01 };
        const [from, to] = side === 'n' || side === 's' ? [room.x0, room.x1] : [room.z0, room.z1];
        return onEdge[side] && span[0] < to && span[1] > from;
    });

/**
 * Pupils' desks in pairs either side of an aisle from the back of the room to the front, each with its chair
 * behind it facing the teacher, row after row while the room lasts.
 */
const deskRows = (context: ChunkContext, room: CellularRoom, front: Side): void => {
    const { random } = context;
    const inside = expandRect(room.rect, -0.3);
    const forward = towards[front];
    const across: Vec2 = [forward[1], -forward[0]];
    const centre = rectCenter(room.rect);
    const lengthwise = forward[0] !== 0;
    const depth = lengthwise ? room.rect.x1 - room.rect.x0 : room.rect.z1 - room.rect.z0;
    // Rows from just behind the teacher's desk back towards the rear wall, an aisle of a metre down the middle.
    for (let back = 2.1; back < depth - 0.9; back += 1.5)
        for (const column of [-1.35, 1.35]) {
            const position: Vec2 = [
                centre[0] + forward[0] * (depth / 2 - back) + across[0] * column,
                centre[1] + forward[1] * (depth / 2 - back) + across[1] * column,
            ];
            const footprint = rectAround(position, lengthwise ? 0.45 : 0.75, lengthwise ? 0.75 : 0.45);
            const fits =
                rectContains(inside, [footprint.x0, footprint.z0]) &&
                rectContains(inside, [footprint.x1, footprint.z1]);
            if (!fits || !random.chance(0.85) || !context.placement.claim(footprint)) continue;

            addDesk(context, { position, turns: turnsToward([-forward[0], -forward[1]]) }, 1.2, 0.5);
            addOfficeChair(
                context,
                {
                    position: [position[0] - forward[0] * 0.5, position[1] - forward[1] * 0.5],
                    turns: turnsToward(forward),
                    pose: { yaw: random.range(-0.3, 0.3) },
                },
                'wooden',
            );
        }
};

/**
 * What a classroom keeps on its walls and in its corners: a board and a clock on the front wall, coat pegs
 * and a stationery cupboard on the back wall.
 */
const furnishWalls = (context: ChunkContext, room: CellularRoom, front: Side): void => {
    const { random } = context;
    const back = oppositeSide[front];
    const [width] = rectSpan(room.rect, front);
    addClassroomBoard(
        context,
        roomWallFace(context, room.rect, front),
        Math.min(2.8, width - 0.8),
        random.chance(0.5) ? 'chalk' : 'white',
    );
    if (width > 4.6)
        addWallClock(context, { ...roomWallFace(context, room.rect, front, width / 2 - 0.9), elevation: 2.5 });

    const cupboard = claimAgainstRoomWall(context, room.rect, back, [0.9, 0.5], 0, -width / 2 + 0.8);
    if (cupboard) addSchoolCupboard(context, cupboard);
    if (random.chance(0.7))
        addCoatPegs(context, roomWallFace(context, room.rect, back, width / 2 - 1.2), random.integer(4, 6));
};

/** The length of the wall of `room` at `side`, and how far the room reaches back from it. */
const rectSpan = (room: Rect, side: Side): Vec2 =>
    side === 'n' || side === 's' ? [room.x1 - room.x0, room.z1 - room.z0] : [room.z1 - room.z0, room.x1 - room.x0];

/**
 * A corridor of classrooms: a room either side every few metres, each with rows of pupils' desks facing the
 * teacher's desk at the front, a board and a clock over it, coat pegs and a cupboard at the back, the chairs
 * left where they were pushed back, the doors shut or ajar. A room that a way runs through is left with the
 * teacher's desk alone.
 */
const classroomWing: Archetype = {
    zone: 'school',
    label: 'Classroom wing',
    weight: 4,
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const { rooms } = cellularPlan(context, {
            corridorWidth: 2.4,
            roomLength: [5, 7.5],
            lights: { kind: 'troffer', odds: { flickering: 0.08, dead: 0.12 } },
        });
        for (const room of rooms) {
            const ends = sides.filter((side) => side !== room.doorSide && side !== oppositeSide[room.doorSide]);
            const front = random.pick(ends);
            furnishWalls(context, room, front);
            const teacher = claimAgainstRoomWall(context, room.rect, front, [1.4, 0.7], 1.1, random.range(-0.8, 0.8));
            if (teacher) addDesk(context, teacher, 1.3, 0.7);
            if (!isPassage(context, room.rect)) deskRows(context, room, front);
        }
        for (const { doorway } of rooms) if (doorway) hangRoomDoor(context, doorway, leftDoor(random, 'flush'));
    },
};

/**
 * A main corridor: banks of lockers down both walls, here and there a cork board over a bench, a drinking
 * fountain, and at one end a trophy cabinet of cups nobody has won for years, under tubes that hum and fail.
 */
const lockerCorridor: Archetype = {
    zone: 'school',
    label: 'Locker corridor',
    weight: 3,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const side of frame.acrossSides)
            alongWall(context, side, 0.4, [1.6, 0.5], (position, turns) => {
                const roll = random.next();
                if (roll < 0.7) addLockerBank(context, { position, turns }, 4);
                else if (roll < 0.85) addWaitingBench(context, { position, turns }, 3);
            });
        for (const side of frame.acrossSides)
            for (let along = 2; along < size - 1.5; along += random.range(2.4, 4)) {
                const hung = hangOnWall(context, side, along, 1.6, [1, 1.95]);
                if (hung && random.chance(0.4)) addWallBoard(context, hung, 1.5);
            }
        const [cabinetSide, fountainSide] = random.chance(0.5)
            ? [frame.startSide, frame.endSide]
            : [frame.endSide, frame.startSide];
        const cabinet = claimAgainstRoomWall(
            context,
            { x0: 0, z0: 0, x1: size, z1: size },
            cabinetSide,
            [1.4, 0.4],
            0.2,
        );
        if (cabinet) addTrophyCabinet(context, cabinet);
        const fountain = claimAgainstRoomWall(
            context,
            { x0: 0, z0: 0, x1: size, z1: size },
            fountainSide,
            [0.5, 0.45],
            0.2,
            1.4,
        );
        if (fountain) addDrinkingFountain(context, fountain);
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.12, dead: 0.2 },
        });
        scatter(context, random.integer(0, 2), [0.3, 0.3], (placement) => addToyBlocks(context, placement), 1);
    },
};

/**
 * An infants' classroom: small tables in clusters, each ringed by tiny chairs in primary colours, a rug in one
 * corner with a rocking horse, blocks and a low shelf, coloured cubbies and coat pegs along a wall, an easel
 * with a painting of a house, and a board hung low.
 */
const infantsClassroom: Archetype = {
    zone: 'school',
    label: "Infants' classroom",
    weight: 2.5,
    build: (context) => {
        const { random, size } = context;
        const daylit = maybeDaylight(context, 0.6, {
            walls: 2,
            glass: 'backlitPanes',
            layout: 'ribbon',
            frame: 'metalPaint',
        });
        const corner: Vec2 = [random.pick([3.6, size - 3.6]), random.pick([3.6, size - 3.6])];
        const rug = rectAround(corner, 2.2, 1.9);
        if (claimClear(context, rug)) {
            addPlayRug(context, { position: corner, turns: 0 }, [3.2, 2.6]);
            addRockingHorse(context, {
                position: [corner[0] + 0.7, corner[1] - 0.3],
                turns: random.pick([0, 1, 2, 3]),
            });
            addToyBlocks(context, { position: [corner[0] - 0.8, corner[1] + 0.3], turns: 0 });
        }
        for (const x of [4.4, 8, 11.6])
            for (const z of [4.4, 8, 11.6]) {
                const at: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
                if (!random.chance(0.8) || !claimClear(context, rectAround(at, 1.1))) continue;

                addChildTable(context, { position: at, turns: random.pick([0, 1]) }, random.pick([4, 4, 6]));
            }
        alongSolidWalls(context, 0.2, [1.8, 0.4], (position, turns, side) => {
            if (!random.chance(0.35)) return;

            addCubbies(context, { position, turns }, 5);
            const hung = hangOnWall(
                context,
                side,
                side === 'n' || side === 's' ? position[0] : position[1],
                1.5,
                [1, 1.3],
            );
            if (hung) addCoatPegs(context, hung, 5);
        });
        const easel = claimFreeSpot(context, random, [0.5, 0.6], { clearance: 0.5 });
        if (easel) addEasel(context, { position: easel, turns: random.pick([0, 1, 2, 3]) }, 'house');
        for (const side of sides) {
            const board = hangOnWall(context, side, size / 2 + random.range(-2, 2), 2.4, [0.9, 1.95]);
            if (board && random.chance(0.4)) {
                addClassroomBoard(context, board, 2.4, 'white');
                break;
            }
        }
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 5.33,
            axis: 'x',
            odds: { flickering: 0.06, dead: daylit ? 0.4 : 0.1 },
        });
    },
};

export const schoolArchetypes = { classroomWing, lockerCorridor, infantsClassroom } satisfies Record<string, Archetype>;
