import { addBookcase } from '../../construction/props/homeProps';
import { addModelSkeleton } from '../../construction/props/modelSkeleton';
import { addDesk, addRoundTable } from '../../construction/props/officeProps';
import {
    addChildTable,
    addClassroomBoard,
    addFumeCupboard,
    addLabBench,
    addLowShelf,
    addPlayRug,
    addSchoolCupboard,
    addStudyCarrel,
} from '../../construction/props/schoolProps';
import { rectAround } from '../../shared/rect';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { alongSolidWalls, fullRect, maybeDaylight, scatter } from './grandKit';
import {
    axisFrame,
    axisFrameTowards,
    ceilingLightGrid,
    claimAgainstRoomWall,
    claimFreeSpot,
    preferredAxis,
} from './recipes';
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
            scatter(context, 1, [0.35, 0.35], (placement) => addModelSkeleton(context, placement), 0.7);
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.1, dead: daylit ? 0.4 : 0.15 },
        });
    },
};

/**
 * A library, of one of two kinds. A children's: low shelves of picture books round the walls and in islands
 * back to back, a rug to read on and tiny chairs. A university's: tall stacks in pairs back to back with an aisle
 * between, study carrels with lamps along the walls and a round table or two.
 */
const schoolLibrary: Archetype = {
    zone: 'school',
    label: 'Library',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const daylit = maybeDaylight(context, 0.5, {
            walls: 2,
            glass: 'backlitPanes',
            layout: 'tall',
            frame: 'metalPaint',
        });
        const frame = axisFrame(preferredAxis(context));
        const children = random.chance(0.5);
        if (children) {
            alongSolidWalls(
                context,
                1.5,
                [1.4, 0.3],
                (position, turns) => {
                    if (random.chance(0.75)) addLowShelf(context, { position, turns }, 1.4);
                },
                sides,
                0,
            );
            for (const along of [5, 11])
                for (const across of [4.4, 5.85, 10.15, 11.6]) {
                    if (
                        !random.chance(0.8) ||
                        !claimClear(
                            context,
                            frame.rect([along - 0.5, along + 0.5], [across - 0.75, across + 0.75]),
                            0.1,
                        )
                    )
                        continue;

                    addLowShelf(context, { position: frame.point(along, across), turns: frame.facingAlong(1) }, 1.4);
                    addLowShelf(
                        context,
                        { position: frame.point(along - 0.3, across), turns: frame.facingAlong(-1) },
                        1.4,
                    );
                }
            const rug = frame.point(8, size / 2);
            if (claimClear(context, rectAround(rug, 2.2), 0.1)) {
                addPlayRug(context, { position: rug, turns: frame.axis === 'x' ? 0 : 1 }, [3.2, 2.6]);
                for (const offset of [-1.7, 1.7]) {
                    const at = frame.point(8, size / 2 + offset);
                    if (claimClear(context, rectAround(at, 0.9), 0.1))
                        addChildTable(context, { position: at, turns: 0 }, 4);
                }
            }
        } else {
            for (const along of [4.6, 8.2, 11.8])
                for (const across of [3.4, 5.9, 10.1, 12.6]) {
                    if (
                        !random.chance(0.88) ||
                        !claimClear(context, frame.rect([along - 0.55, along + 0.4], [across - 1.2, across + 1.2]), 0.1)
                    )
                        continue;

                    addBookcase(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAlong(1) },
                        2.4,
                        'metalPaint',
                    );
                    addBookcase(
                        context,
                        { position: frame.point(along - 0.32, across), turns: frame.facingAlong(-1) },
                        2.4,
                        'metalPaint',
                    );
                }
            alongSolidWalls(
                context,
                0.1,
                [1, 0.75],
                (position, turns) => {
                    if (random.chance(0.35)) addStudyCarrel(context, { position, turns });
                },
                frame.acrossSides,
            );
            scatter(
                context,
                random.integer(1, 2),
                [0.8, 0.8],
                (placement) => addRoundTable(context, placement, 0.8, 4),
                0.8,
            );
        }
        const desk = claimFreeSpot(context, random, [0.8, 0.4], { clearance: 0.6 });
        if (desk) addDesk(context, { position: desk, turns: random.pick([0, 1, 2, 3]) }, 1.6, 0.8);
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.08, dead: daylit ? 0.4 : 0.15 },
        });
    },
};

export const schoolStudyArchetypes = { scienceLab, schoolLibrary } satisfies Record<string, Archetype>;
