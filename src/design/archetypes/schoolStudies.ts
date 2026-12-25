import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb } from '../../construction/elements/lighting';
import { addBookcase } from '../../construction/props/homeProps';
import { addModelSkeleton } from '../../construction/props/modelSkeleton';
import {
    addClassroomBoard,
    addFumeCupboard,
    addLabBench,
    addLowShelf,
    addSchoolCupboard,
    addTinyChair,
} from '../../construction/props/schoolProps';
import { rectAround } from '../../shared/rect';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { alongSolidWalls, fullRect, maybeDaylight, rankOf } from './grandKit';
import { axisFrame, axisFrameTowards, ceilingLightGrid, claimAgainstRoomWall, preferredAxis } from './recipes';
import { claimClear, hangOnWall } from './schoolKit';

/**
 * A science lab: rows of black-topped benches each with a sink, brass gas taps and a few stools, a
 * demonstration bench and a board at the front, fume cupboards along the walls, a model skeleton in a corner.
 */
const scienceLab: Archetype = {
    zone: 'school',
    label: 'Science lab',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const daylit = maybeDaylight(context, 0.5, {
            walls: 2,
            glass: 'backlitPanes',
            layout: 'ribbon',
            frame: 'metalPaint',
        });
        const frame = axisFrameTowards(random.pick(sides));
        const lengthwise = frame.axis === 'x' ? 1 : 0;
        const board = hangOnWall(context, frame.startSide, size / 2 + random.range(-1, 1), 3.2, [0.9, 1.95]);
        if (board) addClassroomBoard(context, board, 3.2, random.chance(0.7) ? 'white' : 'chalk');
        const demonstration = frame.point(2.4, size / 2);
        if (claimClear(context, rectAround(demonstration, 0.7, 1.7), 0.1))
            addLabBench(context, { position: demonstration, turns: lengthwise }, 3.2);
        for (const along of [5.6, 8.3, 11, 13.7])
            for (const across of [4.2, 11.8]) {
                if (
                    !random.chance(0.9) ||
                    !claimClear(context, frame.rect([along - 1, along + 1], [across - 1.6, across + 1.6]), 0.1)
                )
                    continue;

                addLabBench(context, { position: frame.point(along, across), turns: lengthwise }, 3.2);
            }
        alongSolidWalls(
            context,
            2.4,
            [1.7, 0.75],
            (position, turns) => {
                if (random.chance(0.3)) addFumeCupboard(context, { position, turns });
            },
            frame.acrossSides,
            0,
        );
        const cupboard = claimAgainstRoomWall(
            context,
            fullRect(context),
            frame.endSide,
            [0.9, 0.5],
            0,
            random.range(-4, 4),
        );
        if (cupboard) addSchoolCupboard(context, cupboard);
        if (random.chance(0.6))
            rankOf(context, 1, [0.35, 0.35], (placement) => addModelSkeleton(context, placement), 0.7);
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.1, dead: daylit ? 0.4 : 0.15 },
        });
    },
};

/** The rings of low shelves in the children's library: how far out, how many shelves round, and which are left out as ways in. */
const shelfRings = [
    { radius: 2.7, shelves: 12, isGap: (shelf: number) => shelf % 6 === 1 },
    { radius: 5.3, shelves: 24, isGap: (shelf: number) => shelf % 6 === 0 || shelf % 6 === 5 },
] as const;

/** Picture books on shelves no higher than a child, in two rings one inside the other, and a small chair at the heart of them. */
const ringShelves = (context: ChunkContext): void => {
    const middle = context.size / 2;
    context.placement.reserve(rectAround([middle, middle], 5.6));
    context.mesh.disc('schoolCarpetPurple', [middle, middle], [0, 2.2], 0.012);
    for (const { radius, shelves, isGap } of shelfRings)
        for (let shelf = 0; shelf < shelves; shelf++) {
            if (isGap(shelf)) continue;

            const angle = ((shelf + 0.5) / shelves) * Math.PI * 2;
            const [out, off] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
            const pose = { yaw: Math.atan2(-out, -off) };
            addLowShelf(context, { position: [middle + out, middle + off], turns: 0, pose }, 1.3);
        }
    addTinyChair(context, { position: [middle, middle], turns: context.random.pick([0, 1, 2, 3]) }, 'toyRed');
    addBulb(context, [middle, 2, middle], { cableTop: context.ceilingHeight });
};

/** Steel stacks back to back in line both ways, from the floor to over your head. */
const straightStacks = (context: ChunkContext): void => {
    const frame = axisFrame(preferredAxis(context));
    for (const along of [2.6, 4.7, 6.8, 9.6, 11.7, 13.8])
        for (const across of [2.8, 5.3, 10.7, 13.2]) {
            if (!claimClear(context, frame.rect([along - 0.5, along + 0.5], [across - 1.2, across + 1.2]), 0.1))
                continue;

            for (const sign of [1, -1] as const)
                addBookcase(
                    context,
                    { position: frame.point(along + sign * 0.16, across), turns: frame.facingAlong(sign) },
                    2.4,
                    'metalPaint',
                );
        }
};

/**
 * A library, of one of two kinds. A children's: low shelves of picture books in two rings, one inside the other, and a
 * small chair under a lamp in the middle. A university's: steel stacks, back to back and in line both ways, and nobody at
 * them.
 */
const schoolLibrary: Archetype = {
    zone: 'school',
    label: 'Library',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        const daylit = maybeDaylight(context, 0.5, {
            walls: 2,
            glass: 'backlitPanes',
            layout: 'tall',
            frame: 'metalPaint',
        });
        if (context.random.chance(0.6)) ringShelves(context);
        else straightStacks(context);
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: context.size / 3,
            axis: preferredAxis(context),
            odds: { flickering: 0, dead: daylit ? 0.6 : 0.3 },
        });
    },
};

export const schoolStudyArchetypes = { scienceLab, schoolLibrary } satisfies Record<string, Archetype>;
