import type { ChunkContext } from '../../construction/ChunkContext';
import { hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addNoticeBoard } from '../../construction/props/hallProps';
import { addRadiator } from '../../construction/props/homeFurniture';
import { addLockerBank, addVendingMachine, addWaitingBench, addWasteBin } from '../../construction/props/officeProps';
import {
    addChildTable,
    addClassroomBoard,
    addCoatPegs,
    addCubbies,
    addDisplayBoard,
    addDrinkingFountain,
    addFireExtinguisher,
    addPlayRug,
    addToyBlocks,
    addTrophyCabinet,
    addWallBoard,
} from '../../construction/props/schoolProps';
import { addEasel, addRockingHorse } from '../../construction/props/sculptureProps';
import { addPlant } from '../../construction/props/spaProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { alongSolidWalls, maybeDaylight, scatter } from './grandKit';
import { alongWall, axisFrame, ceilingLightGrid, claimAgainstRoomWall, claimFreeSpot, preferredAxis } from './recipes';
import { claimClear, hangOnWall } from './schoolKit';
import { type CorridorWall, keepCorridorsClear, onCorridorWall, planSchool } from './schoolPlan';
import { furnishClassroom, type SchoolEra, schoolEraOf } from './schoolRooms';

/** A fitting of a corridor wall: its width along it, its depth out from it (none when hung on the wall), and how it is drawn. */
type WallFitting = {
    width: [number, number];
    depth: number;
    weight: number;
    /** How far its origin stands off the wall: its middle for a prop drawn about its centre, nothing for one drawn from its back. */
    origin?: number;
    once?: boolean;
    draw: (context: ChunkContext, placement: { position: Vec2; turns: 0 | 1 | 2 | 3 }, width: number) => void;
};

const fittings = {
    lockers: {
        width: [1.2, 2.0],
        depth: 0.5,
        weight: 5,
        origin: 0.25,
        draw: (context, placement, width) => addLockerBank(context, placement, Math.round(width / 0.4)),
    },
    display: {
        width: [1.8, 2.8],
        depth: 0,
        weight: 3,
        draw: (context, placement, width) => addDisplayBoard(context, placement, width),
    },
    cork: {
        width: [1.2, 1.8],
        depth: 0,
        weight: 2,
        draw: (context, placement, width) => addWallBoard(context, placement, width),
    },
    notice: {
        width: [1.0, 1.0],
        depth: 0,
        weight: 1,
        draw: (context, placement) => addNoticeBoard(context, placement),
    },
    pegs: {
        width: [1.4, 2.0],
        depth: 0,
        weight: 4,
        draw: (context, placement, width) => addCoatPegs(context, placement, Math.round(width / 0.3)),
    },
    cubbies: {
        width: [1.4, 1.8],
        depth: 0.4,
        weight: 2,
        draw: (context, placement, width) => addCubbies(context, placement, Math.round(width / 0.36)),
    },
    bench: {
        width: [1.5, 1.5],
        depth: 0.4,
        weight: 2,
        origin: 0.15,
        draw: (context, placement) => addWaitingBench(context, placement, 3),
    },
    radiator: {
        width: [0.9, 1.1],
        depth: 0.2,
        weight: 3,
        draw: (context, placement) => addRadiator(context, placement),
    },
    honours: {
        width: [1.4, 1.4],
        depth: 0.4,
        weight: 1,
        once: true,
        origin: 0.2,
        draw: (context, placement) => addTrophyCabinet(context, placement),
    },
    fountain: {
        width: [0.5, 0.5],
        depth: 0.45,
        weight: 1,
        once: true,
        origin: 0.2,
        draw: (context, placement) => addDrinkingFountain(context, placement),
    },
    extinguisher: {
        width: [0.3, 0.3],
        depth: 0,
        weight: 1,
        once: true,
        draw: (context, placement) => addFireExtinguisher(context, placement),
    },
    vending: {
        width: [0.9, 0.9],
        depth: 0.8,
        weight: 1,
        once: true,
        origin: 0.4,
        draw: (context, placement) => addVendingMachine(context, placement),
    },
    bin: {
        width: [0.4, 0.4],
        depth: 0.4,
        weight: 1,
        origin: 0.2,
        draw: (context, placement) => addWasteBin(context, placement),
    },
    plant: {
        width: [0.6, 0.6],
        depth: 0.6,
        weight: 1,
        origin: 0.3,
        draw: (context, placement) => addPlant(context, placement, 1.4),
    },
} satisfies Record<string, WallFitting>;

type FittingId = keyof typeof fittings;

/** What lines the corridors of each kind of school, by odds. */
const corridorFittings: Record<SchoolEra, Partial<Record<FittingId, number>>> = {
    secondary: { lockers: 5, display: 2, cork: 2, notice: 1, bench: 1, fountain: 1, extinguisher: 1, bin: 1 },
    infants: { pegs: 5, display: 4, cubbies: 2, bench: 1, extinguisher: 1 },
    modern: { pegs: 4, display: 5, cubbies: 1, bench: 1, extinguisher: 1 },
    grammar: { pegs: 4, honours: 1, cork: 2, radiator: 3, bench: 2, extinguisher: 1 },
    university: { notice: 3, cork: 2, bench: 2, vending: 1, plant: 1, extinguisher: 1, display: 1 },
};

/** Free stretches of a corridor wall between its doors, `keep` clear either side of each. */
const stretchesOf = (wall: CorridorWall, keep: number): [number, number][] => {
    const stretches: [number, number][] = [];
    let cursor = wall.span[0] + 0.3;
    for (const [start, end] of [...wall.doors].sort((a, b) => a[0] - b[0])) {
        if (start - keep > cursor) stretches.push([cursor, start - keep]);
        cursor = Math.max(cursor, end + keep);
    }
    if (cursor < wall.span[1] - 0.3) stretches.push([cursor, wall.span[1] - 0.3]);
    return stretches;
};

/**
 * Fits out the walls of a school's corridors, the finish of its wing deciding what lines them: lockers and
 * display boards, rails of coats and bags, honours boards over radiators, noticeboards and a vending machine.
 */
const dressCorridors = (context: ChunkContext, walls: readonly CorridorWall[], era: SchoolEra): void => {
    const { random } = context;
    const odds = { ...corridorFittings[era] };
    for (const wall of walls)
        for (const [from, to] of stretchesOf(wall, 0.45)) {
            let cursor = from;
            while (cursor < to - 0.9) {
                const id = random.weighted(odds) as FittingId;
                const fitting: WallFitting = fittings[id];
                const width = random.range(fitting.width[0], fitting.width[1]);
                if (cursor + width > to) break;

                const where = onCorridorWall(wall, cursor + width / 2, width, fitting.depth, fitting.origin ?? 0);
                const fits = fitting.depth === 0 || context.placement.claim(where.footprint, { borderMargin: 0.05 });
                if (fits) {
                    fitting.draw(context, { position: where.position, turns: where.turns }, width);
                    if (fitting.once) delete odds[id];
                }
                cursor += width + random.range(0.15, 0.9);
            }
        }
};

/**
 * A corridor of classrooms, as a school has them: a main corridor 2.8 m wide down the middle with a
 * classroom of 45 to 60 m² either side, and a cross corridor from every side whose door lies on the corridor's
 * line, so corridors run on into the next chunk's. Each room has its door onto the corridor and its windows on
 * the outer wall, and is furnished for the school its wing is: an infants' with low tables, a carpet and cubbies;
 * an old grammar school's with iron desks and a master's platform; a 1970s secondary's with tables for two and a
 * projector; a university's seminar room with a U of tables. The corridor wall has lockers or coat pegs, display
 * boards, radiators and a fire extinguisher by turns.
 */
const classroomWing: Archetype = {
    zone: 'school',
    label: 'Classroom wing',
    weight: 12,
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const era = schoolEraOf(context);
        maybeDaylight(context, 0.95, {
            walls: 4,
            glass: 'backlitPanes',
            layout: era === 'grammar' ? 'tall' : 'ribbon',
            frame: 'metalPaint',
            sides: era === 'modern' ? axisFrame(preferredAxis(context)).acrossSides : undefined,
        });
        const plan = planSchool(context, {
            lights: { kind: era === 'university' ? 'troffer' : 'tube', odds: { flickering: 0.06, dead: 0.1 } },
        });
        const ends: Side[] = [plan.frame.startSide, plan.frame.endSide, ...plan.frame.acrossSides];
        for (const room of plan.rooms) furnishClassroom(context, room, ends, era);
        dressCorridors(context, plan.walls, era);
        keepCorridorsClear(context, plan);
        for (const { doorway } of plan.rooms) if (doorway) hangRoomDoor(context, doorway, leftDoor(random, 'flush'));
    },
};

/**
 * A main corridor with the school's stores and offices off it: banks of lockers down both walls, a bench or a
 * cork board between them, a drinking fountain, and at one end a trophy cabinet of cups nobody has won for years,
 * under tubes that hum and fail.
 */
const lockerCorridor: Archetype = {
    zone: 'school',
    label: 'Locker corridor',
    weight: 2,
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
    weight: 1.2,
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
