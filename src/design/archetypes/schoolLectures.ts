import { addPendant } from '../../construction/elements/lighting';
import { addPupilDesk } from '../../construction/props/classroomProps';
import { addTabletChair } from '../../construction/props/lectureProps';
import { addOfficeChair, addRoundTable, addVendingMachine, addWasteBin } from '../../construction/props/officeProps';
import { addLectern } from '../../construction/props/salonProps';
import {
    addCanteenTable,
    addClassroomBoard,
    addProjectionScreen,
    addServingCounter,
    addWallClock,
} from '../../construction/props/schoolProps';
import { addPlant } from '../../construction/props/spaProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { addTier, alongSolidWalls, fullRect, maybeDaylight, scatter } from './grandKit';
import { axisFrameTowards, ceilingLightGrid, claimAgainstRoomWall, preferredAxis } from './recipes';
import { claimClear, hangOnWall } from './schoolKit';

/**
 * A large raked lecture theatre: straight rows of tablet-arm chairs on stepped tiers rising from the lecturer's
 * floor to the back wall, a step to every row down two aisles with a lit nosing, a wall of timber panelling
 * behind the top row, and at the front a lectern, boards and a big projection screen.
 */
const lectureTheatre: Archetype = {
    zone: 'school',
    label: 'Lecture theatre',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(6.8);
        const frame = axisFrameTowards(random.pick(sides));
        const [floorDepth, pitch, rise, rows] = [3.4, 0.96, 0.24, 11];
        const [left, right] = [2.4, size - 2.4];
        // Side aisles at floor level, and a walkway behind the top row, join every door of the room; the
        // rows themselves are reached by the steps of the two aisles between the blocks of seats.
        const aisles: Vec2[] = [
            [5.2, 6.2],
            [9.8, 10.8],
        ];
        context.placement.reserve(frame.rect([floorDepth, size - 1.5], [left, right]));
        for (let row = 0; row < rows; row++) {
            const [from, to] = [floorDepth + row * pitch, floorDepth + (row + 1) * pitch];
            const height = (row + 1) * rise;
            const tier = frame.rect([from, to], [left, right]);
            mesh.box('schoolTerrazzo', [tier.x0, 0, tier.z0], [tier.x1, height, tier.z1], ['bottom']);
            context.addFloorRegion(tier, height);
            for (const [a, b] of aisles) {
                const nosing = frame.rect([from, from + 0.04], [a + 0.1, b - 0.1]);
                mesh.box('ledAmber', [nosing.x0, height, nosing.z0], [nosing.x1, height + 0.012, nosing.z1]);
            }
            for (let seat = 0; seat < 20; seat++) {
                const across = left + 0.35 + seat * 0.575;
                if (across > right - 0.3 || aisles.some(([a, b]) => across > a - 0.25 && across < b + 0.25)) continue;
                if (!random.chance(0.96)) continue;

                addTabletChair(context, {
                    position: frame.point(from + 0.6, across),
                    turns: frame.facingAlong(-1),
                    elevation: height,
                    pose: { yaw: random.range(-0.05, 0.05) },
                });
            }
        }
        const back = frame.rect([size - 0.15, size], [0.2, size - 0.2]);
        mesh.box('woodPanel', [back.x0, 0, back.z0], [back.x1, 2.8, back.z1]);
        maybeDaylight(context, 0.3, {
            walls: 1,
            layout: 'clerestory',
            glass: 'backlitMilk',
            frame: 'metalPaint',
            top: 6.5,
        });
        for (const offset of [-5.4, 5.4]) {
            const board = hangOnWall(context, frame.startSide, size / 2 + offset, 3.2, [0.9, 1.95]);
            if (board) addClassroomBoard(context, board, 3.2, random.chance(0.5) ? 'chalk' : 'white');
        }
        const screen = hangOnWall(context, frame.startSide, size / 2, 5.2, [1.6, 4.9]);
        if (screen) addProjectionScreen(context, screen, 5);
        const lectern = frame.point(1.7, size / 2 - 3.2);
        if (claimClear(context, rectAround(lectern, 0.5), 0.1))
            addLectern(context, { position: lectern, turns: frame.facingAlong(1) });
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 5.33,
            axis: frame.axis,
            odds: { flickering: 0.06, dead: 0.2 },
        });
    },
};

/**
 * An exam hall: rows and rows of single desks and chairs set exactly in line, each with its candidate number card,
 * an invigilator's table at the front with a big clock over it, tall windows, and the clock's ticking the only sound.
 */
const examHall: Archetype = {
    zone: 'school',
    label: 'Exam hall',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(5.2);
        maybeDaylight(context, 0.6, { walls: 2, layout: 'tall', glass: 'backlitPanes', frame: 'metalPaint', top: 4.4 });
        const frame = axisFrameTowards(random.pick(sides));
        const columns = 8;
        const rows = 7;
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const position = frame.point(4.4 + row * 1.5, 1.6 + column * 1.82 + (column > 3 ? 0.4 : 0));
                if (!claimClear(context, rectAround(position, 0.8, 0.8), 0.1)) continue;

                addPupilDesk(context, { position, turns: frame.facingAlong(-1) }, 'single');
            }
        const table = frame.point(1.6, size / 2);
        if (claimClear(context, rectAround(table, 1.3, 0.5), 0.1)) {
            addPupilDesk(context, { position: table, turns: frame.facingAlong(1) }, 'seminar', 4);
            addOfficeChair(context, { position: frame.point(0.9, size / 2), turns: frame.facingAlong(1) }, 'task');
        }
        const clock = hangOnWall(context, frame.startSide, size / 2 + 1.5, 1, [2.4, 3.2]);
        if (clock) addWallClock(context, { ...clock, elevation: 2.9 });
        const board = hangOnWall(context, frame.startSide, size / 2 - 2, 3, [0.9, 1.95]);
        if (board) addClassroomBoard(context, board, 3, 'white');
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.05, dead: 0.2 },
        });
    },
};

/**
 * A university refectory: round tables with chairs ringed round them under a bright ceiling, a self-service counter
 * and a bank of vending machines against the walls, plants in tubs and bins.
 */
const refectory: Archetype = {
    zone: 'school',
    label: 'Refectory',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        const daylit = maybeDaylight(context, 0.8, {
            walls: 3,
            layout: 'ribbon',
            glass: 'backlitPanes',
            frame: 'metalPaint',
        });
        const whole = fullRect(context);
        const first = random.integer(0, 3);
        for (let attempt = 0; attempt < 4; attempt++) {
            const counter = claimAgainstRoomWall(
                context,
                whole,
                sides[(first + attempt) % 4],
                [4.8, 0.95],
                0,
                random.range(-2, 2),
            );
            if (!counter) continue;

            addServingCounter(context, counter, 4.6);
            break;
        }
        for (const x of [4.4, 8, 11.6])
            for (const z of [4.4, 8, 11.6]) {
                const at: Vec2 = [x + random.range(-0.4, 0.4), z + random.range(-0.4, 0.4)];
                if (!random.chance(0.85) || !claimClear(context, rectAround(at, 1.25))) continue;

                addRoundTable(context, { position: at, turns: 0 }, 1.05);
                for (let chair = 0; chair < 4; chair++) {
                    const angle = (chair / 4) * Math.PI * 2 + random.range(-0.3, 0.3);
                    const out = random.range(0.7, 0.95);
                    addOfficeChair(
                        context,
                        {
                            position: [at[0] + Math.sin(angle) * out, at[1] + Math.cos(angle) * out],
                            turns: ((Math.round(angle / (Math.PI / 2)) + 2) % 4) as 0 | 1 | 2 | 3,
                        },
                        'visitor',
                    );
                }
            }
        alongSolidWalls(context, 1.6, [0.9, 0.8], (position, turns) => {
            if (random.chance(0.18)) addVendingMachine(context, { position, turns });
            else if (random.chance(0.2)) addPlant(context, { position, turns }, 1.5);
        });
        scatter(context, 2, [0.25, 0.25], (placement) => addWasteBin(context, placement), 0.7);
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 4,
            axis: preferredAxis(context),
            odds: { flickering: 0.06, dead: daylit ? 0.5 : 0.15 },
        });
    },
};

/**
 * A great hall: oak panelling to the beams, long refectory tables set lengthways with benches, a high table
 * on a dais across the far end under a row of pendant lamps, and a lectern for grace.
 */
const greatHall: Archetype = {
    zone: 'school',
    label: 'Great hall',
    weight: 1,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(7);
        maybeDaylight(context, 0.8, { walls: 2, layout: 'tall', glass: 'backlitPanes', frame: 'metalPaint', top: 5.8 });
        const frame = axisFrameTowards(random.pick(sides));
        for (const across of [
            [0, 0.2],
            [size - 0.2, size],
        ] satisfies Vec2[]) {
            const strip = frame.rect([0, size], across);
            mesh.box('woodPanel', [strip.x0, 0, strip.z0], [strip.x1, 2.6, strip.z1], ['bottom']);
        }
        const dais = frame.rect([0, 2.8], [1.2, size - 1.2]);
        if (addTier(context, dais, 0.3, 'officeParquet', 0)) {
            addPupilDesk(
                context,
                { position: frame.point(1.8, size / 2), turns: frame.facingAlong(-1), elevation: 0.3 },
                'seminar',
                6,
            );
            addLectern(context, {
                position: frame.point(1.0, size / 2 - 3.3),
                turns: frame.facingAlong(1),
                elevation: 0.3,
            });
        }
        const lengthways = frame.axis === 'x';
        for (const across of [4.4, 8, 11.6]) {
            const position = frame.point(9.4, across);
            const footprint = lengthways ? rectAround(position, 5.6, 1.0) : rectAround(position, 1.0, 5.6);
            if (claimClear(context, footprint, 0.1))
                addCanteenTable(context, { position, turns: lengthways ? 0 : 1 }, 10);
        }
        for (const across of [3.2, 6.4, 9.6, 12.8]) {
            const at = frame.point(3.4, across);
            addPendant(context, at, random.range(4.2, 5));
        }
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 8,
            axis: frame.axis,
            odds: { flickering: 0.05, dead: 0.3 },
        });
    },
};

export const schoolLectureArchetypes = { lectureTheatre, examHall, refectory, greatHall } satisfies Record<
    string,
    Archetype
>;
