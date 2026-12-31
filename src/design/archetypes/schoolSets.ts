import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addBulb } from '../../construction/elements/lighting';
import { addCurtain } from '../../construction/elements/surreal';
import { addPupilDesk } from '../../construction/props/classroomProps';
import { addCabinetBlock } from '../../construction/props/officeHallProps';
import { addOfficeChair } from '../../construction/props/officeProps';
import {
    addDinnerTray,
    addHonoursBoard,
    addLitLocker,
    addRingTable,
    boardFace,
    lockerFace,
} from '../../construction/props/schoolHallProps';
import { addCanteenTable, addTinyChair } from '../../construction/props/schoolProps';
import { addStoreClock } from '../../construction/props/storeHallProps';
import { polarOffset } from '../../shared/geometry';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { addTier, maybeDaylight, roofWithBarrel } from './grandKit';
import {
    axisFrame,
    axisFrameTowards,
    ceilingLightGrid,
    footprintOf,
    preferredAxis,
    solidSides,
    turnsToward,
    twinsIn,
} from './recipes';
import { claimClear } from './schoolKit';

/** The halls of the school that are each made of one thing, over and over, with one of them not like the rest. */

/** Takes floor for one of the many things set out in lines, up to the walls and into the corners. */
const claimInLine = (context: ChunkContext, rect: Rect): boolean =>
    claimClear(context, rect, 0.1, { ignoreCorners: true });

/** The side a hall looks towards: a solid wall where there is one. */
const headOf = (context: ChunkContext): Side =>
    context.random.pick(solidSides(context).length ? solidSides(context) : [...sides]);

/** Where the banks of lockers stand across the hall, and the two stretches each is long. */
const banks = {
    across: [1.9, 3.9, 5.9, 10.1, 12.1, 14.1],
    along: [
        [1.5, 6.3],
        [9.7, 14.5],
    ],
    deep: 0.8,
} as const;

/**
 * Streets of lockers, two storeys of them, back to back in ranks with lanes between no wider than your arms. They are all
 * shut but one, a little way down one of the lanes, and the light down there comes out of it.
 */
const lockerCorridor: Archetype = {
    zone: 'school',
    label: 'Locker streets',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(5.2);
        const { random } = context;
        const frame = axisFrame(preferredAxis(context));
        const stood: { across: number; along: Vec2 }[] = [];
        for (const across of banks.across)
            for (const [from, to] of banks.along) {
                const block = frame.rect([from, to], [across - banks.deep / 2, across + banks.deep / 2]);
                if (!claimInLine(context, block)) continue;

                addCabinetBlock(context, block, lockerFace[1] * 2, 'locker');
                stood.push({ across, along: [from, to] });
            }
        const inner = stood.filter(({ across }) => across > 3 && across < 13);
        const lit = inner.length ? random.pick(inner) : stood[0];
        if (lit) {
            const sign = lit.across < 8 ? -1 : 1;
            const door = Math.floor((lit.along[1] - lit.along[0]) / lockerFace[0] / 2);
            addLitLocker(context, {
                position: frame.point(
                    lit.along[0] + (door + 0.5) * lockerFace[0],
                    lit.across + sign * (banks.deep / 2 + 0.002),
                ),
                turns: frame.facingAcross(sign),
            });
        }
        for (const along of [3, 8, 13]) {
            const [x, z] = frame.point(along, 8);
            addBulb(context, [x, 3.7, z], { cableTop: context.ceilingHeight });
        }
    },
};

/** The rings of tiny chairs round the big one: how far out, and what colour. */
const storyRings = [
    { radius: 2.5, shell: 'toyRed' },
    { radius: 3.5, shell: 'toyYellow' },
    { radius: 4.5, shell: 'toyBlue' },
] as const;

/** How wide the ways in through the rings are, either side of their middles. */
const wayIn = 0.95;

/**
 * Story time. Three rings of chairs for very small children, a colour to each ring, all looking in at the chair in the
 * middle, which is for somebody very big.
 */
const infantsClassroom: Archetype = {
    zone: 'school',
    label: 'Story time',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'schoolVinylPrimary',
            wallLower: 'schoolBlockSky',
            wallUpper: 'schoolBlockSky',
        });
        context.raiseCeiling(5);
        const { size, mesh, random } = context;
        maybeDaylight(context, 1, { walls: 2, glass: 'backlitPanes', layout: 'ribbon', frame: 'metalPaint', top: 3.2 });
        const middle: Vec2 = [size / 2, size / 2];
        mesh.disc('schoolCarpetPurple', middle, [0, 1.75], 0.012);
        context.placement.reserve(rectAround(middle, 1.2));
        addOfficeChair(
            context,
            { position: middle, turns: random.pick([0, 1, 2, 3]), pose: { scale: 3.4 }, decay: 'whole' },
            'wooden',
        );
        for (const { radius, shell } of storyRings) {
            const count = Math.round((radius * Math.PI * 2) / 0.62);
            for (let chair = 0; chair < count; chair++) {
                const angle = ((chair + 0.5) / count) * Math.PI * 2;
                const [out, off] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
                if (Math.min(Math.abs(out), Math.abs(off)) < wayIn) continue;

                addTinyChair(
                    context,
                    { position: [middle[0] + out, middle[1] + off], turns: 0, pose: { yaw: Math.atan2(-out, -off) } },
                    shell,
                );
            }
        }
        addBulb(context, [middle[0], 4, middle[1]], { cableTop: context.ceilingHeight });
    },
};

/** A place at a dinner table: how many a side, and how far apart; where its tables stand, and how low the lamps hang. */
const dinner = { places: 8, pitch: 0.7, across: [4.4, 11.6], along: [4.05, 11.95], lamp: 2.1 } as const;

/**
 * Dinner is served, under a barrel of plaster and oak ribs that was built for something grander. Two tables run the
 * length of the hall, and at every place on them is the same yellow tray, with the same dinner on it.
 */
const dinnerHall: Archetype = {
    zone: 'school',
    label: 'Dinner hall',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        roofWithBarrel(context, frame, { spring: 3.3, rise: 3.6, ribEvery: 4, rib: 'deskOak', ribWidth: 0.26 });
        const turns = frame.axis === 'x' ? 0 : 1;
        const long = dinner.places * dinner.pitch + 0.1;
        const alike = twinsIn(context, 0.6);
        for (const across of dinner.across)
            for (const along of dinner.along) {
                const table = { position: frame.point(along, across), turns } as const;
                if (!claimInLine(context, footprintOf(table, [long, 1.5]))) continue;

                alike(() => addCanteenTable(context, table, long));
                context.withFrame(table, () => {
                    for (let place = 0; place < dinner.places; place++)
                        for (const side of [-1, 1] as const)
                            addDinnerTray(
                                context,
                                {
                                    position: [(place - (dinner.places - 1) / 2) * dinner.pitch, side * 0.21],
                                    turns: side > 0 ? 0 : 2,
                                },
                                0.76,
                            );
                });
            }
        for (const across of dinner.across)
            for (const along of [2.2, 5.9, 10.1, 13.8]) {
                const [x, z] = frame.point(along, across);
                addBulb(context, [x, dinner.lamp, z], { cableTop: 5.6, candela: 8 });
            }
    },
};

/** How far from the wall behind it the assembly hall's curtain hangs, and how deep the stage before it is. */
const stage = { curtain: 3, front: 5.4, height: 0.3 } as const;

/**
 * Assembly. Every chair in the dark hall is the same chair, in line, and they all face a red curtain as wide as the room
 * and higher than a house. On the stage in front of it one chair stands in the light, looking back at them. A door on the
 * far side lets you in behind the curtain.
 */
const assemblyHall: Archetype = {
    zone: 'school',
    label: 'Assembly hall',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeParquet', wallLower: 'officePanelling', wallUpper: 'schoolDistemper' });
        context.raiseCeiling(8.2);
        const { random, size } = context;
        const frame = axisFrameTowards(random.pick(sides));
        const middle = size / 2;
        const alike = twinsIn(context, 0.6);
        const lit = { position: frame.point(4.3, middle), turns: frame.facingAlong(1), elevation: stage.height };
        if (
            addTier(context, frame.rect([stage.curtain, stage.front], [2, size - 2]), stage.height, 'officeParquet', 0)
        ) {
            addCurtain(
                context,
                frame.point(stage.curtain, 1.5),
                frame.point(stage.curtain, size - 1.5),
                [0.02, context.ceilingHeight - 0.4],
                'velvet',
            );
            alike(() => addOfficeChair(context, lit, 'visitor'));
        }
        for (let along = 7.4; along < size - 1.6; along += 1.36)
            for (const across of [2.3, 3, 3.7, 4.4, 5.1, 5.8, 10.2, 10.9, 11.6, 12.3, 13, 13.7]) {
                const chair = { position: frame.point(along, across), turns: frame.facingAlong(-1) };
                if (claimInLine(context, footprintOf(chair, [0.46, 0.46])))
                    alike(() => addOfficeChair(context, chair, 'visitor'));
            }
        const [[lampX, lampZ], [chairX, chairZ]] = [frame.point(9.5, middle), lit.position];
        context.addFloodlight([lampX, 7.6, lampZ], [chairX, stage.height + 0.5, chairZ], {
            spread: 0.17,
            color: 0xfff0d2,
            candela: 90,
            behavior: steadyLight,
        });
        const [fillX, fillZ] = frame.point(11, middle);
        context.addLight([fillX, 5, fillZ], { color: 0xb9c4dc, candela: 6, behavior: steadyLight, fill: true });
    },
};

/** Where the exam's desks stand: how many deep and across, with a way through the middle each way. */
const exam = {
    along: [3.2, 4.7, 6.2, 9.8, 11.3, 12.8, 14.3],
    across: [1.7, 3.3, 4.9, 6.5, 9.5, 11.1, 12.7, 14.3],
} as const;

/**
 * An exam: single desks in line both ways, all the same desk with the same sheet of paper on it, under a clock three
 * metres across with its hands going round. One of the desks has been turned to face the others.
 */
const examHall: Archetype = {
    zone: 'school',
    label: 'Exam hall',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(7);
        const { random, size, mesh } = context;
        const frame = axisFrameTowards(headOf(context));
        maybeDaylight(context, 1, {
            walls: 2,
            layout: 'tall',
            glass: 'backlitMilk',
            frame: 'metalPaint',
            top: 6.2,
            sides: frame.acrossSides,
        });
        const alike = twinsIn(context);
        const turned: Vec2 = [random.integer(1, 5), random.integer(1, 6)];
        exam.along.forEach((along, row) => {
            exam.across.forEach((across, column) => {
                const isTurned = row === turned[0] && column === turned[1];
                const desk = { position: frame.point(along, across), turns: frame.facingAlong(isTurned ? -1 : 1) };
                if (!claimInLine(context, rectAround(desk.position, 0.62))) return;

                alike(() => addPupilDesk(context, desk, 'single'));
                mesh.withFrame(
                    desk,
                    () => mesh.box('plasticWhite', [-0.105, 0, -0.16], [0.105, 0.003, 0.137], ['bottom']),
                    0.756,
                );
            });
        });
        const [x, , z] = wallFacePoint(frame.endSide, size / 2, 0);
        const [nx, , nz] = wallFaceNormal(frame.endSide);
        const clock = { radius: 1.5, middle: 5.1 };
        if (context.mountOnWall(frame.endSide, [size / 2 - 1.6, size / 2 + 1.6], [3.5, 6.7]))
            addStoreClock(context, { position: [x, z], turns: turnsToward([nx, nz]) }, clock.middle, {
                radius: clock.radius,
                hour: random.range(0, 12),
                running: true,
                paint: { face: 'plasticWhite', hands: 'darkPaint' },
            });
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: size / 3,
            axis: frame.axis,
            odds: { flickering: 0, dead: 0.5 },
        });
    },
};

/** The ring everyone eats at: its table's inner and outer edge, how far out the chairs stand, and the ways in. */
const ring = { table: [4.2, 4.95], chairs: 5.4, gap: 0.27, places: 7 } as const;

/**
 * The refectory: one table that goes the whole way round, broken only where you come in, with every chair at the outside
 * of it looking in. In the middle, under the only lamp, is one more chair.
 */
const refectory: Archetype = {
    zone: 'school',
    label: 'Refectory',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'schoolTerrazzo',
            wallLower: 'schoolBlockCream',
            wallUpper: 'schoolBlockCream',
        });
        context.raiseCeiling(4.4);
        const { size, random } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const alike = twinsIn(context);
        const quarter = Math.PI / 2;
        for (let part = 0; part < 4; part++) {
            const [from, to] = [part * quarter + ring.gap, (part + 1) * quarter - ring.gap];
            addRingTable(context, middle, [...ring.table], [from, to]);
            for (let place = 0; place < ring.places; place++) {
                const angle = from + ((to - from) * (place + 0.5)) / ring.places;
                const [out, off] = polarOffset(angle, ring.chairs);
                const chair = {
                    position: [middle[0] + out, middle[1] + off] as Vec2,
                    turns: 0,
                    pose: { yaw: Math.atan2(-out, -off) },
                } as const;
                alike(() => addOfficeChair(context, chair, 'visitor'));
            }
        }
        context.placement.reserve(rectAround(middle, 5.8));
        alike(() => addOfficeChair(context, { position: middle, turns: random.pick([0, 1, 2, 3]) }, 'visitor'));
        addBulb(context, [middle[0], 2.3, middle[1]], { cableTop: context.ceilingHeight });
        for (const x of [2.6, size - 2.6])
            for (const z of [2.6, size - 2.6])
                context.addLight([x, 2.9, z], { color: 0xffe3b4, candela: 3, behavior: steadyLight, fill: true });
    },
};

/** The rows of honours boards up the great hall's walls: where each begins, and how far from board to board. */
const honours = { rows: [0.75, 2.45, 4.15, 5.85, 7.55, 9.25], pitch: 2.5, over: 3.4 } as const;

/**
 * The great hall. Its walls are honours boards from the skirting to the roof, name over name in gilt, more than there can
 * have been children, and the hall between them is empty. One board, at the height of your eyes, has been left for the
 * next.
 */
const greatHall: Archetype = {
    zone: 'school',
    label: 'Great hall',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeParquet', wallLower: 'woodPanel', wallUpper: 'woodPanel' });
        context.raiseCeiling(11.2);
        const { size, random } = context;
        const middle = size / 2;
        addBacklitCeiling(context, rectOf(4.5, 4.5, size - 4.5, size - 4.5), context.ceilingHeight, { strength: 3.4 });
        const boards = sides.flatMap((side) => {
            const shape = context.info.edges[side].shape;
            return honours.rows.flatMap((height) =>
                [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]
                    .map((step) => ({ side, height, along: middle + step * honours.pitch }))
                    .filter(({ along }) => {
                        const isOverDoor = height > honours.over;
                        const isWall = isOverDoor || shape.kind === 'wall' || Math.abs(along - middle) > 3;
                        const stretch: Vec2 = [along - boardFace[0] / 2, along + boardFace[0] / 2];
                        return (
                            shape.kind !== 'open' &&
                            isWall &&
                            context.mountOnWall(side, stretch, [height, height + boardFace[1]])
                        );
                    }),
            );
        });
        const low = boards.filter(({ height }) => height < 1);
        const blank = low.length ? random.pick(low) : undefined;
        for (const board of boards) {
            const [x, , z] = wallFacePoint(board.side, board.along, 0);
            const [nx, , nz] = wallFaceNormal(board.side);
            addHonoursBoard(context, { position: [x, z], turns: turnsToward([nx, nz]) }, board.height, {
                blank: board === blank,
            });
        }
    },
};

export const schoolSetArchetypes = {
    lockerCorridor,
    infantsClassroom,
    dinnerHall,
    assemblyHall,
    examHall,
    refectory,
    greatHall,
} satisfies Record<string, Archetype>;
