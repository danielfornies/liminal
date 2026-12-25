import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import {
    addBunting,
    addEaselBoard,
    addPoster,
    addProjector,
    addPupilDesk,
    addTeacherPlatform,
    type DeskKind,
} from '../../construction/props/classroomProps';
import { addRadiator } from '../../construction/props/homeFurniture';
import { addBookcase } from '../../construction/props/homeProps';
import {
    addBeanbag,
    addComputerBench,
    addFrieze,
    addInteractiveScreen,
    addPaintingBoard,
    addPortraitStrip,
    addTableGroup,
    addTrayUnit,
    type TableGroupKind,
    tableGroupFootprints,
} from '../../construction/props/modernClassProps';
import { addDesk, addOfficeChair, addWasteBin } from '../../construction/props/officeProps';
import {
    addChildTable,
    addClassroomBoard,
    addCoatPegs,
    addCubbies,
    addDisplayBoard,
    addInfantsSink,
    addLowShelf,
    addPlayRug,
    addProjectionScreen,
    addSchoolCupboard,
    addToyBlocks,
    addWallBoard,
    addWallClock,
} from '../../construction/props/schoolProps';
import { addPlant } from '../../construction/props/spaProps';
import { rectOf } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { claimAgainstRoomWall, turnsToward } from './recipes';
import { roomWallFace } from './schoolKit';
import type { SchoolRoom } from './schoolPlan';

/** The kind of school a wing is: by the finish its wing takes (`finishes` in `zones/learning.ts`). */
export type SchoolEra = 'secondary' | 'infants' | 'grammar' | 'university' | 'modern';

const eras = [
    'secondary',
    'infants',
    'grammar',
    'university',
    'modern',
    'modern',
    'modern',
] as const satisfies readonly SchoolEra[];

/** The school of this chunk's wing: its finish decides whether it is a 1970s secondary, an infants', an old grammar school, a university or a modern primary. */
export const schoolEraOf = (context: ChunkContext): SchoolEra => eras[context.info.record.finish ?? 0] ?? 'secondary';

const towards: Record<Side, Vec2> = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

/**
 * A classroom seen from its front wall, the one with the board: `at(back, lateral)` is the floor point `back`
 * metres from that wall and `lateral` metres from the room's middle line, positive towards the pupils' right.
 */
export type RoomFrame = {
    front: Side;
    rect: Rect;
    forward: Vec2;
    depth: number;
    width: number;
    at: (back: number, lateral: number) => Vec2;
    /** Turns that face a prop towards the board, and towards the back of the room. */
    towardsFront: QuarterTurns;
    towardsBack: QuarterTurns;
    /** The floor a block occupies: `ahead` towards the board and `behind` away from it, `half` either side. */
    block: (back: number, lateral: number, half: number, ahead: number, behind: number) => Rect;
};

/** The thickness of wall to keep out of when measuring a room's floor. */
const wallAllowance = 0.1;

export const frameOfRoom = (room: Rect, front: Side): RoomFrame => {
    const forward = towards[front];
    const across: Vec2 = [forward[1], -forward[0]];
    const lengthways = forward[0] !== 0;
    const depth = (lengthways ? room.x1 - room.x0 : room.z1 - room.z0) - wallAllowance * 2;
    const width = (lengthways ? room.z1 - room.z0 : room.x1 - room.x0) - wallAllowance * 2;
    const centre: Vec2 = [(room.x0 + room.x1) / 2, (room.z0 + room.z1) / 2];
    const at = (back: number, lateral: number): Vec2 => [
        centre[0] + forward[0] * (depth / 2 - back) + across[0] * lateral,
        centre[1] + forward[1] * (depth / 2 - back) + across[1] * lateral,
    ];
    return {
        front,
        rect: room,
        forward,
        depth,
        width,
        at,
        towardsFront: turnsToward(forward),
        towardsBack: turnsToward([-forward[0], -forward[1]]),
        block: (back, lateral, half, ahead, behind) => {
            const [a, b] = [at(back - ahead, lateral - half), at(back + behind, lateral + half)];
            return rectOf(a[0], a[1], b[0], b[1]);
        },
    };
};

/** Whether the room's edge wall at `side` has an opening in it. */
const openOnEdge = (context: ChunkContext, room: Rect, side: Side): boolean => {
    const span = openSpanOf(context.info.edges[side].shape);
    const { size } = context;
    const onEdge = { n: room.z0 <= 0.01, s: room.z1 >= size - 0.01, w: room.x0 <= 0.01, e: room.x1 >= size - 0.01 }[
        side
    ];
    if (!span || !onEdge) return false;

    const [from, to] = side === 'n' || side === 's' ? [room.x0, room.x1] : [room.z0, room.z1];
    return span[0] < to && span[1] > from;
};

/** The wall of a room that its board hangs on: one of the two walls across the corridor, one with no opening in it. */
export const frontOf = (context: ChunkContext, room: SchoolRoom, ends: readonly Side[]): Side => {
    const candidates = ends.filter((side) => side !== room.doorSide && side !== oppositeSide[room.doorSide]);
    const open = candidates.filter((side) => !openOnEdge(context, room.rect, side));
    return context.random.pick(open.length ? open : candidates);
};

const free = (context: ChunkContext, rect: Rect): boolean =>
    context.clearOfStairs(rect) && context.placement.claim(rect, { borderMargin: 0.05 });

/** The way left between columns of desks and tables, wide enough to walk even past one set down askew. */
const aisleMeters = 0.85;

/** Lateral offsets of `count` columns `width` wide with an aisle between, centred on the room's middle line. */
const columnsOf = (count: number, width: number): number[] =>
    Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * (width + aisleMeters));

type GridOptions = {
    kind: DeskKind;
    seats?: number;
    width: number;
    pitch: number;
    startBack: number;
    reach: number;
    skip?: number;
};

/**
 * Rows of pupils' desks from `startBack` metres off the front wall to the back of the room, each desk facing the
 * board with its pupils behind it, as many columns as the room's width takes.
 */
const deskRows = (context: ChunkContext, frame: RoomFrame, options: GridOptions): number => {
    const { random } = context;
    const columns = Math.max(1, Math.floor((frame.width - 0.8 + aisleMeters) / (options.width + aisleMeters)));
    let placed = 0;
    for (let back = options.startBack; back + options.reach <= frame.depth - 0.35; back += options.pitch)
        for (const lateral of columnsOf(columns, options.width)) {
            const footprint = frame.block(back, lateral, options.width / 2 + 0.05, 0.32, options.reach - 0.32);
            if (!free(context, footprint)) continue;

            const spot = frame.at(back, lateral);
            const skewed = random.chance(0.35);
            addPupilDesk(
                context,
                {
                    position: spot,
                    turns: frame.towardsFront,
                    pose: skewed ? { yaw: random.range(-0.06, 0.06) } : undefined,
                },
                options.kind,
                options.seats,
            );
            placed++;
        }
    return placed;
};

/** A teacher's own desk and chair against the front wall, `offset` along it. */
const teacherDesk = (context: ChunkContext, frame: RoomFrame, offset: number): void => {
    const desk = claimAgainstRoomWall(context, frame.rect, frame.front, [1.4, 0.7], 1.0, offset);
    if (!desk) return;

    addDesk(context, desk, 1.3, 0.7, { screen: true });
    const [dx, dz] = frame.forward;
    addOfficeChair(
        context,
        {
            position: [desk.position[0] - dx * 0.75, desk.position[1] - dz * 0.75],
            turns: frame.towardsFront,
            pose: { yaw: context.random.range(-0.4, 0.4) },
        },
        'task',
    );
};

/** What every classroom keeps along its walls: a clock, coat pegs and a cupboard at the back, radiators under the windows. */
const furnishWalls = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame, era: SchoolEra): void => {
    const { random } = context;
    const outer = oppositeSide[room.doorSide];
    const back = oppositeSide[frame.front];
    if (frame.width > 4.6)
        addWallClock(context, {
            ...roomWallFace(context, room.rect, frame.front, frame.width / 2 - 0.9),
            elevation: 2.45,
        });

    const cupboard = claimAgainstRoomWall(
        context,
        room.rect,
        back,
        [era === 'grammar' ? 1.1 : 0.9, 0.5],
        0,
        -frame.width / 2 + 0.9,
    );
    if (cupboard) addSchoolCupboard(context, cupboard, era === 'grammar' ? 1.1 : 0.9);
    if (era === 'secondary' || era === 'infants' || era === 'modern') {
        const pegs = roomWallFace(context, room.rect, back, frame.width / 2 - 1.3);
        addCoatPegs(context, pegs, random.integer(4, 7));
    }
    for (let radiator = 0; radiator < (era === 'university' ? 0 : 2); radiator++) {
        const spot = claimAgainstRoomWall(
            context,
            room.rect,
            outer,
            [1.0, 0.2],
            0,
            (radiator === 0 ? -1 : 1) * random.range(1.2, 2.2),
        );
        if (spot) addRadiator(context, spot);
    }
};

/** A secondary classroom of the 1970s: rows of tables for two with plastic chairs, a teacher's desk, a whiteboard, a projector and its screen, posters. */
const secondaryClassroom = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame): void => {
    const { random } = context;
    addClassroomBoard(
        context,
        roomWallFace(context, room.rect, frame.front, -0.9),
        Math.min(3.2, frame.width - 1.5),
        'white',
    );
    const screen = roomWallFace(context, room.rect, frame.front, frame.width / 2 - 1.5);
    addProjectionScreen(context, screen, 1.8);
    addProjector(context, {
        position: frame.at(3.2, 0),
        turns: frame.towardsBack,
    });
    teacherDesk(context, frame, random.range(0.6, frame.width / 2 - 1));
    if (!room.passage)
        deskRows(context, frame, { kind: 'paired', width: 1.2, pitch: 1.3, startBack: 2.25, reach: 1.05 });
    const posters = random.integer(2, 4);
    for (let poster = 0; poster < posters; poster++)
        addPoster(
            context,
            {
                ...roomWallFace(context, room.rect, oppositeSide[room.doorSide], random.range(-2.6, 2.6)),
                elevation: random.range(0, 0.3),
            },
            0.55,
        );
    const bin = claimAgainstRoomWall(context, room.rect, frame.front, [0.35, 0.35], 0.2, frame.width / 2 - 0.6);
    if (bin) addWasteBin(context, bin);
};

/** An old grammar school's classroom: iron double desks in rows, a raised platform with a high desk, a blackboard and an easel, tall windows' radiators. */
const grammarClassroom = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame): void => {
    const { random } = context;
    addClassroomBoard(
        context,
        roomWallFace(context, room.rect, frame.front, 0),
        Math.min(3.8, frame.width - 1.0),
        'chalk',
    );
    const lateral = random.range(-1.2, 1.2);
    const platform = frame.block(0.1, lateral, 1.4, 0, 1.45);
    if (free(context, platform)) {
        const spot = frame.at(0.8, lateral);
        addTeacherPlatform(context, { position: spot, turns: frame.towardsBack }, [2.8, 1.4]);
    }
    const easel = frame.at(1.6, lateral + (random.chance(0.5) ? 2.0 : -2.0));
    if (free(context, rectOf(easel[0] - 0.7, easel[1] - 0.7, easel[0] + 0.7, easel[1] + 0.7)))
        addEaselBoard(context, { position: easel, turns: frame.towardsBack });
    if (!room.passage) deskRows(context, frame, { kind: 'iron', width: 1.2, pitch: 1.32, startBack: 2.75, reach: 1.0 });
    const bookcase = claimAgainstRoomWall(
        context,
        room.rect,
        oppositeSide[frame.front],
        [1.2, 0.35],
        0.17,
        frame.width / 2 - 1,
    );
    if (bookcase) addBookcase(context, bookcase, 1.2);
};

/** An infants' classroom: low tables in groups of four to six with tiny chairs, a carpet corner and reading nook, a sink and trays, cubbies, displays of children's work. */
const infantsClassroom = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame): void => {
    const { random } = context;
    addClassroomBoard(
        context,
        roomWallFace(context, room.rect, frame.front, 0),
        Math.min(2.6, frame.width - 1.5),
        'white',
    );
    const sink = claimAgainstRoomWall(context, room.rect, frame.front, [1.2, 0.5], 0, -frame.width / 2 + 1.0);
    if (sink) addInfantsSink(context, sink);
    const cubbies = claimAgainstRoomWall(
        context,
        room.rect,
        oppositeSide[room.doorSide],
        [1.8, 0.4],
        0,
        random.range(-1.5, 1.5),
    );
    if (cubbies) addCubbies(context, cubbies, 5);
    const teacher = claimAgainstRoomWall(context, room.rect, frame.front, [1.2, 0.6], 1.0, frame.width / 2 - 1.6);
    if (teacher) addDesk(context, teacher, 1.2, 0.6);
    const side = random.chance(0.5) ? 1 : -1;
    const nook = frame.at(frame.depth - 1.1, side * (frame.width / 2 - 1.2));
    if (free(context, rectOf(nook[0] - 1.0, nook[1] - 0.9, nook[0] + 1.0, nook[1] + 0.9))) {
        addPlayRug(context, { position: nook, turns: frame.towardsFront }, [2.0, 1.8]);
        addToyBlocks(context, { position: [nook[0], nook[1]], turns: 0 });
        const shelf = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[frame.front],
            [1.4, 0.35],
            0,
            side * (frame.width / 2 - 1.6),
        );
        if (shelf) addLowShelf(context, shelf, 1.4);
    }
    if (!room.passage)
        for (const back of [1.8, 3.5, 5.2])
            for (const lateral of [-1.5, 1.5]) {
                if (back + 0.84 > frame.depth - 0.3) continue;

                const spot = frame.at(back, lateral);
                if (!free(context, rectOf(spot[0] - 0.84, spot[1] - 0.84, spot[0] + 0.84, spot[1] + 0.84))) continue;

                addChildTable(context, { position: spot, turns: random.pick([0, 1] as const) }, random.pick([4, 6, 6]));
            }
    addBunting(
        context,
        { position: frame.at(frame.depth / 2, 0), turns: frame.towardsBack },
        Math.min(frame.depth, 6) - 0.6,
        context.ceilingHeight - 0.35,
    );
    const display = roomWallFace(context, room.rect, oppositeSide[room.doorSide], -frame.width / 2 + 1.5);
    addDisplayBoard(context, display, 2.2);
    const wall = roomWallFace(context, room.rect, oppositeSide[frame.front], 0);
    addDisplayBoard(context, wall, 2.4);
};

/** A reading corner at the back of a classroom on side `reading`: a rug with three beanbags and a low shelf of books. */
const readingCorner = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame, reading: 1 | -1): void => {
    const half = frame.width / 2;
    const nook = frame.at(frame.depth - 1.1, reading * (half - 1.3));
    if (free(context, rectOf(nook[0] - 1.05, nook[1] - 0.95, nook[0] + 1.05, nook[1] + 0.95))) {
        addPlayRug(context, { position: nook, turns: frame.towardsFront }, [2.1, 1.9]);
        for (const [dx, dz] of [
            [-0.5, -0.3],
            [0.35, 0.1],
            [-0.1, 0.55],
        ])
            addBeanbag(context, { position: [nook[0] + dx, nook[1] + dz], turns: 0, pose: { yaw: dx } }, 0.7);
        const shelf = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[frame.front],
            [1.4, 0.35],
            0,
            reading * (half - 1.5),
        );
        if (shelf) addLowShelf(context, shelf, 1.4);
    }
};

/** The tables of a modern classroom: one layout picked for the whole room, repeated in rows and columns, an aisle between, over the floor the other furniture leaves. */
const layModernTables = (context: ChunkContext, frame: RoomFrame): void => {
    const { random } = context;
    const kind = random.pick(['six', 'six', 'ring', 'kidney', 'sled', 'sled'] as const satisfies TableGroupKind[]);
    const [groupWidth, groupDepth] = tableGroupFootprints[kind];
    const columns = Math.max(1, Math.floor((frame.width - 0.6 + aisleMeters) / (groupWidth + aisleMeters)));
    for (let row = 1.5 + groupDepth / 2; row + groupDepth / 2 <= frame.depth - 0.05; row += groupDepth + 0.2)
        for (const column of columnsOf(columns, groupWidth))
            for (const [shiftBack, shiftAcross] of [
                [0, 0],
                [0.4, 0],
                [-0.4, 0],
                [0, 0.4],
                [0, -0.4],
            ]) {
                const [back, lateral] = [row + shiftBack, column + shiftAcross];
                const footprint = frame.block(
                    back,
                    lateral,
                    groupWidth / 2 - 0.1,
                    groupDepth / 2 - 0.1,
                    groupDepth / 2 - 0.1,
                );
                if (!free(context, footprint)) continue;

                const turns =
                    kind === 'sled'
                        ? frame.towardsFront
                        : (((frame.towardsFront + random.integer(0, 3)) % 4) as QuarterTurns);
                addTableGroup(context, { position: frame.at(back, lateral), turns }, kind);
                break;
            }
};

/**
 * A modern primary classroom: a whiteboard beside an interactive screen, a reading corner of rug, beanbags and a low
 * shelf, a sink, tray units and a bench of computers, and over the floor a layout of tables for some twenty-eight
 * pupils that the room picks at random: groups of six, rings of trapezoid tables, wave tables on stools or pairs on sleds.
 * Its walls carry paintings, portraits and a frieze, and pennants hang across it.
 */
const modernClassroom = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame): void => {
    const { random } = context;
    const half = frame.width / 2;
    addClassroomBoard(
        context,
        roomWallFace(context, room.rect, frame.front, -half / 2),
        Math.min(2.4, half - 0.5),
        'white',
    );
    addInteractiveScreen(
        context,
        roomWallFace(context, room.rect, frame.front, half / 2 + 0.1),
        Math.min(1.9, half - 0.9),
    );
    addFrieze(context, { ...roomWallFace(context, room.rect, frame.front, 0), elevation: 0.2 }, frame.width - 1.0);
    const teacherSide = random.chance(0.5) ? 1 : -1;
    const desk = claimAgainstRoomWall(context, room.rect, frame.front, [1.4, 0.7], 1.0, teacherSide * (half - 0.9));
    if (desk) {
        addDesk(context, desk, 1.3, 0.7, { screen: true });
        const [dx, dz] = frame.forward;
        addOfficeChair(
            context,
            {
                position: [desk.position[0] - dx * 0.75, desk.position[1] - dz * 0.75],
                turns: frame.towardsFront,
                pose: { yaw: random.range(-0.5, 0.5) },
            },
            'task',
        );
    }
    const sink = claimAgainstRoomWall(context, room.rect, frame.front, [1.2, 0.5], 0, -teacherSide * (half - 0.8));
    if (sink) addInfantsSink(context, sink);
    const reading = random.chance(0.5) ? (1 as const) : -1;
    readingCorner(context, room, frame, reading);
    const bench = claimAgainstRoomWall(
        context,
        room.rect,
        oppositeSide[frame.front],
        [2.4, 0.7],
        0,
        -reading * (half - 1.8),
    );
    if (bench) addComputerBench(context, bench, 3);
    for (let unit = 0; unit < 2; unit++) {
        const tray = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[room.doorSide],
            [1.2, 0.5],
            0,
            (unit === 0 ? -1 : 1) * random.range(0.8, 2.0),
        );
        if (tray) addTrayUnit(context, tray, 3);
    }
    if (!room.passage) layModernTables(context, frame);
    addPortraitStrip(context, roomWallFace(context, room.rect, oppositeSide[frame.front], 0), frame.width - 0.8);
    for (const offset of [-half / 2, half / 2]) {
        const board = random.chance(0.8);
        if (board) addPaintingBoard(context, roomWallFace(context, room.rect, oppositeSide[frame.front], offset), 1.8);
    }
    for (const fraction of [0.33, 0.66])
        addBunting(
            context,
            { position: frame.at(frame.depth * fraction, 0), turns: frame.towardsBack },
            frame.width - 0.8,
            context.ceilingHeight - 0.3,
        );
};

/** A university seminar room: a U of long tables open to a whiteboard and screen, a chair behind every place, a lectern. */
const seminarRoom = (context: ChunkContext, room: SchoolRoom, frame: RoomFrame): void => {
    const { random } = context;
    addClassroomBoard(
        context,
        roomWallFace(context, room.rect, frame.front, -1.0),
        Math.min(2.6, frame.width - 2),
        'white',
    );
    addProjectionScreen(context, roomWallFace(context, room.rect, frame.front, frame.width / 2 - 1.6), 1.8);
    addProjector(context, { position: frame.at(3.4, 0), turns: frame.towardsBack });
    if (room.passage) return;

    const seats = 3;
    const tableWidth = seats * 0.62;
    const half = Math.min(frame.width / 2 - 1.3, tableWidth + 0.5);
    const base = frame.depth - 1.5;
    // The base of the U across the back, facing the board; its arms run towards the board on either side.
    const baseTables = Math.max(1, Math.floor((half * 2) / tableWidth));
    for (let table = 0; table < baseTables; table++) {
        const lateral = (table - (baseTables - 1) / 2) * tableWidth;
        const spot = frame.at(base, lateral);
        if (free(context, frame.block(base, lateral, tableWidth / 2, 0.45, 1.0)))
            addPupilDesk(context, { position: spot, turns: frame.towardsFront }, 'seminar', seats);
    }
    for (const side of [-1, 1] as const)
        for (let table = 0; table < 2; table++) {
            const back = base - 1.6 - table * (tableWidth + 0.15);
            if (back < 2.2) continue;

            const spot = frame.at(back, side * half);
            // Facing across to the other arm: a quarter turn from the board's way.
            const turns = ((frame.towardsFront + (side === 1 ? 3 : 1)) % 4) as QuarterTurns;
            const footprint = rectOf(spot[0] - 1.0, spot[1] - 1.0, spot[0] + 1.0, spot[1] + 1.0);
            if (free(context, footprint)) addPupilDesk(context, { position: spot, turns }, 'seminar', seats);
        }
    const lectern = claimAgainstRoomWall(context, room.rect, frame.front, [0.6, 0.5], 0.9, random.range(-0.5, 0.5));
    if (lectern) addDesk(context, lectern, 1.0, 0.6, { screen: true });
    const plant = claimAgainstRoomWall(
        context,
        room.rect,
        oppositeSide[frame.front],
        [0.5, 0.5],
        0.3,
        frame.width / 2 - 0.5,
    );
    if (plant) addPlant(context, plant, 1.5);
};

/** Fits out one classroom of a plan for the school its wing is: see {@link SchoolEra}. */
export const furnishClassroom = (
    context: ChunkContext,
    room: SchoolRoom,
    ends: readonly Side[],
    era: SchoolEra,
): void => {
    const frame = frameOfRoom(room.rect, frontOf(context, room, ends));
    if (era === 'secondary') secondaryClassroom(context, room, frame);
    else if (era === 'grammar') grammarClassroom(context, room, frame);
    else if (era === 'infants') infantsClassroom(context, room, frame);
    else if (era === 'modern') modernClassroom(context, room, frame);
    else seminarRoom(context, room, frame);
    if (era !== 'university') furnishWalls(context, room, frame, era);
    if (era !== 'infants' && era !== 'modern' && context.random.chance(0.4))
        addWallBoard(
            context,
            roomWallFace(context, room.rect, oppositeSide[frame.front], context.random.range(-2, 2)),
            1.4,
        );
};
