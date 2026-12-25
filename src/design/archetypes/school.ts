import type { ChunkContext } from '../../construction/ChunkContext';
import { hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addNoticeBoard } from '../../construction/props/hallProps';
import { addRadiator } from '../../construction/props/homeFurniture';
import { addLockerBank, addVendingMachine, addWaitingBench, addWasteBin } from '../../construction/props/officeProps';
import {
    addCoatPegs,
    addCubbies,
    addDisplayBoard,
    addDrinkingFountain,
    addFireExtinguisher,
    addTrophyCabinet,
    addWallBoard,
} from '../../construction/props/schoolProps';
import { addPlant } from '../../construction/props/spaProps';
import type { Vec2 } from '../../types/geometry';
import { type Side } from '../../types/world';
import type { Archetype } from './archetype';
import { maybeDaylight } from './grandKit';
import { axisFrame, preferredAxis } from './recipes';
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

export const schoolArchetypes = { classroomWing } satisfies Record<string, Archetype>;
