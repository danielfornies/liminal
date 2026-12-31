import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb } from '../../construction/elements/lighting';
import { addSkylight } from '../../construction/elements/structure';
import { addBookcase } from '../../construction/props/homeProps';
import { addOfficeChair } from '../../construction/props/officeProps';
import {
    addBurners,
    addClassroomBoard,
    addLabBench,
    addLowShelf,
    addTinyChair,
} from '../../construction/props/schoolProps';
import { addEasel } from '../../construction/props/sculptureProps';
import { polarOffset } from '../../shared/geometry';
import { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { addTier, maybeDaylight } from './grandKit';
import { axisFrame, axisFrameTowards, ceilingLightGrid, footprintOf, preferredAxis, twinsIn } from './recipes';
import { claimClear, hangOnWall } from './schoolKit';

/**
 * Where the benches of the lab stand, in line both ways, with a way through the middle; and how long one may be, and how far
 * from the middle of its place, the longest that is clear of the doorways first. A burner goes on every `pitch` of it.
 */
const lab = {
    along: [2.9, 5.7, 10.3, 13.1],
    across: [4.35, 11.65],
    fits: [
        [5.2, 0],
        [3.9, 0.65],
        [3.9, -0.65],
        [2.6, 1.3],
        [2.6, -1.3],
    ],
    pitch: 1.3,
} as const;

/**
 * A science lab after the lesson. The blinds are down and the lamps are off, and on every black bench, in line from one
 * wall to the other, every burner is lit.
 */
const scienceLab: Archetype = {
    zone: 'school',
    label: 'Science lab',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'schoolTerrazzo', wallLower: 'deskWalnut' });
        const { random, size } = context;
        const frame = axisFrameTowards(random.pick(sides));
        const turns = frame.axis === 'x' ? 1 : 0;
        const alike = twinsIn(context, 0.6);
        const board = hangOnWall(context, frame.startSide, size / 2 + 3.4, 3.2, [0.9, 1.95]);
        if (board) addClassroomBoard(context, board, 3.2, 'chalk');
        for (const along of lab.along)
            for (const across of lab.across) {
                const placed = (off: number) => ({ position: frame.point(along, across + off), turns }) as const;
                const fit = lab.fits.find(([long, off]) =>
                    claimClear(context, footprintOf(placed(off), [long, 1.6]), 0.1, { ignoreCorners: true }),
                );
                if (!fit) continue;

                const [long, off] = fit;
                alike(() => addLabBench(context, placed(off), long));
                addBurners(context, placed(off), long, long / lab.pitch);
            }
        context.addLight([size / 2, 2.6, size / 2], { color: 0x9db8ff, candela: 4, behavior: steadyLight, fill: true });
    },
};

/** The ring of easels in the art room: how far out they stand, how many, and how near an axis of the room is left open. */
const easels = { radius: 4.5, count: 16, wayIn: 1.3 } as const;

/**
 * The art room, under a skylight. A ring of easels stands about one chair, every one of them turned to it, and on every one
 * is the same portrait of whoever sat there. The chair is empty.
 */
const artRoom: Archetype = {
    zone: 'school',
    label: 'Art room',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'floorboards', wallLower: 'schoolPlasterWhite', wallUpper: 'schoolPlasterWhite' });
        context.raiseCeiling(4.8);
        const { random, size } = context;
        const middle = size / 2;
        addSkylight(context, rectAround([middle, middle], 1.9), { shaftHeight: 1.6, sunbeam: false });
        if (addTier(context, rectAround([middle, middle], 1), 0.18, 'floorboards', 0))
            addOfficeChair(
                context,
                { position: [middle, middle], turns: random.pick([0, 1, 2, 3]), elevation: 0.18 },
                'visitor',
            );
        context.placement.reserve(rectAround([middle, middle], easels.radius + 0.8));
        context.addLight([middle, 3.4, middle], { color: 0xf4f1e6, candela: 22, behavior: steadyLight, fill: true });
        const [seed, variant] = [random.integer(1, 2 ** 30), random.integer(0, 2)];
        for (let easel = 0; easel < easels.count; easel++) {
            const angle = ((easel + 0.5) / easels.count) * Math.PI * 2;
            const [out, off] = polarOffset(angle, easels.radius);
            if (Math.min(Math.abs(out), Math.abs(off)) < easels.wayIn) continue;

            const placement = {
                position: [middle + out, middle + off] as Vec2,
                turns: 0,
                pose: { yaw: Math.atan2(-out, -off) },
            } as const;
            context.withRandom(new SeededRandom(seed), () =>
                addEasel(context, placement, 'portrait', { width: 0.72, variant }),
            );
        }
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

export const schoolStudyArchetypes = { scienceLab, artRoom, schoolLibrary } satisfies Record<string, Archetype>;
