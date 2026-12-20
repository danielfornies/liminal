import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addGalleryBench,
    addGallerySpot,
    addGuardChair,
    addHangingThreads,
    addHeap,
    addMobile,
    addObjectGrid,
    addPlanChest,
    addPrintCase,
    addVideoScreen,
    addWallLabel,
    type InstallationObject,
} from '../../construction/props/galleryProps';
import {
    type AbstractKind,
    addAbstractForm,
    addGiantEgg,
    addMonolith,
    addStandingRing,
    drawPainting,
} from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { hangPainting, hangPaintings, paintingSubjects } from '../artworks';
import type { Archetype } from './archetype';
import { benchBeforeWall } from './galleryKit';
import { alongSolidWalls, fullRect } from './grandKit';
import { axisFrame, claimFreeSpot, footprintOf, forwardOf, preferredAxis, solidSides, turnsToward } from './recipes';

const abstractKinds = [
    'twistedColumn',
    'pearls',
    'hollowCube',
    'linkedRings',
    'spire',
    'gate',
    'leaningSlab',
] as const satisfies AbstractKind[];
const formMaterials = [
    'chrome',
    'plasticWhite',
    'plasticRed',
    'concrete',
    'marbleBlack',
    'bronze',
] as const satisfies MaterialKey[];

/** One piece too big for a door, somewhere free in the room: a huge abstract form, a slab of black stone, an egg, or a ring to walk through. */
const addHugePiece = (context: ChunkContext): boolean => {
    const { random } = context;
    const kind = random.weighted({ abstract: 4, monolith: 1.5, egg: 1.2, ring: 1.2 });
    const wanted = random.range(3, 5);
    let height = wanted;
    let half = kind === 'ring' ? height * 0.6 : height * 0.5;
    let position = claimFreeSpot(context, random, [half, half], { clearance: 1, attempts: 60 });
    if (!position) {
        // Too much in the way for the great one: a smaller form.
        height = wanted * 0.6;
        half *= 0.6;
        position = claimFreeSpot(context, random, [half, half], { clearance: 1, attempts: 60 });
    }
    if (!position) return false;

    const placement: PropPlacement = { position, turns: random.pick([0, 1, 2, 3] as const) };
    if (kind === 'monolith')
        addMonolith(context, placement, height + 1, random.pick(['obsidian', 'galleryBlack'] as const));
    else if (kind === 'egg')
        addGiantEgg(context, placement, height, random.pick(['plasticWhite', 'chrome', 'marbleStatuary'] as const));
    else if (kind === 'ring')
        addStandingRing(context, placement, height + 0.5, random.pick(['chrome', 'bronze', 'plasticRed'] as const));
    else addAbstractForm(context, placement, random.pick(abstractKinds), height, random.pick(formMaterials));
    context.addSight(position, half);
    return true;
};

/**
 * A contemporary hall: a room two storeys high under a laylight, huge forms too big for any door standing in
 * it, and a work that takes the whole floor: a field of threads hung from the ceiling, rows of one identical
 * object, a heap of pigment, a mobile turning above it all.
 */
const installationHall: Archetype = {
    zone: 'gallery',
    label: 'Installation hall',
    weight: 2.2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([7, 9]));
        const ceiling = context.ceilingHeight;
        addBacklitCeiling(context, rectOf(1.2, 1.2, size - 1.2, size - 1.2), ceiling, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
        const centre: Vec2 = [size / 2, size / 2];
        const work = random.weighted({ threads: 2, grid: 2, heap: 1.5, none: 0.8 });
        if (work === 'threads' && context.placement.claim(rectAround(centre, 3.6)))
            addHangingThreads(
                context,
                rectOf(centre[0] - 3.4, centre[1] - 3.4, centre[0] + 3.4, centre[1] + 3.4),
                ceiling,
                0.42,
            );
        else if (work === 'grid' && context.placement.claim(rectAround(centre, 3.4)))
            addObjectGrid(
                context,
                centre,
                { columns: 4, rows: random.pick([3, 4]), pitch: 1.7 },
                {
                    kind: random.pick(['cube', 'drum', 'cone', 'sphere'] as const satisfies InstallationObject[]),
                    height: random.range(0.6, 1.1),
                    material: random.pick(['plasticWhite', 'metalDark', 'chrome', 'plasticRed'] as const),
                },
            );
        else if (work === 'heap' && context.placement.claim(rectAround(centre, 2.4)))
            addHeap(
                context,
                { position: centre, turns: 0 },
                random.range(1.5, 2),
                random.pick(['plasticRed', 'plasticYellow', 'plasticWhite'] as const),
            );
        for (let piece = random.integer(1, 2); piece > 0; piece--) addHugePiece(context);
        if (random.chance(0.5)) {
            const spot = claimFreeSpot(context, random, [0.9, 0.9], { clearance: 0.4 });
            if (spot) addMobile(context, { position: spot, turns: 0 }, ceiling, random.range(1.2, 2));
        }
        if (random.chance(0.6)) addGalleryBench(context, { position: [size / 2, size - 1.8], turns: 0 }, 2.4);
    },
};

/**
 * A quiet room: one small picture hung high and alone on a wall made too big for it, a label beside it, a
 * long bench facing it across the bare floor and, in a corner, a chair where the guard sits.
 */
const quietRoom: Archetype = {
    zone: 'gallery',
    label: 'Quiet room',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([7, 9]));
        addBacklitCeiling(context, rectOf(2, 2, size - 2, size - 2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 0.7,
        });
        const recent = random.chance(0.5);
        const subject = random.pick(
            recent ? (['monochrome', 'squares', 'colourField'] as const) : (['portrait', 'moon', 'window'] as const),
        );
        const width = random.range(0.5, 0.9);
        for (const side of random.shuffle(solidSides(context))) {
            const frame = recent ? 'galleryBlack' : 'galleryDarkOak';
            if (!hangPainting(context, side, size / 2, { subject, width, frame, centre: 1.55 })) continue;

            addWallLabel(context, side, size / 2 + width / 2 + 0.35);
            const [x, , z] = wallFacePoint(side, size / 2, 0, 1.4);
            addGallerySpot(context, [x, z], context.ceilingHeight, 10);
            benchBeforeWall(context, side, size / 2, 4.4, 2.6);
            break;
        }
        const corners: Vec2[] = [
            [0.9, 0.9],
            [size - 0.9, 0.9],
            [0.9, size - 0.9],
            [size - 0.9, size - 0.9],
        ];
        for (const corner of random.shuffle(corners)) {
            if (!context.placement.claim(rectAround(corner, 0.55))) continue;

            addGuardChair(context, {
                position: corner,
                turns: turnsToward([size / 2 - corner[0], size / 2 - corner[1]]),
            });
            break;
        }
    },
};

/** The stretches of the edge wall at `side` that its opening leaves solid, `margin` clear of the opening and the corners. */
const solidSpans = (context: ChunkContext, side: Side, margin = 0.12): Vec2[] => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return [[margin, context.size - margin]];
    return [
        [margin, span[0] - margin],
        [span[1] + margin, context.size - margin],
    ];
};

/** Lines the edge walls matt black, floor to ceiling, round their openings; and the floor black too. */
const blackenRoom = (context: ChunkContext): void => {
    context.mesh.level('galleryBlack', fullRect(context), 0.006);
    for (const side of sides)
        for (const [from, to] of solidSpans(context, side, 0.2))
            if (to - from > 0.8)
                addWallPanel(
                    context,
                    side,
                    [from, to],
                    [0.1, context.ceilingHeight - 0.12],
                    'galleryBlack',
                    'galleryBlack',
                );
};

/**
 * A black box: black walls and floor and no light but the film playing on a big screen at one end, its
 * colours moving over the benches set out in rows in the dark.
 */
const blackBox: Archetype = {
    zone: 'gallery',
    label: 'Black box',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        blackenRoom(context);
        const width = random.range(4, 6);
        const wall = random.shuffle(solidSides(context))[0];
        const frame = axisFrame(preferredAxis(context));
        let placement: PropPlacement;
        let floor: Rect;
        if (wall) {
            const [x, , z] = wallFacePoint(wall, size / 2, 0, 0.3);
            placement = { position: [x, z], turns: turnsToward([size / 2 - x, size / 2 - z]) };
            const [ax, , az] = wallFacePoint(wall, size / 2 - width / 2 - 0.2, 0, 0);
            const [bx, , bz] = wallFacePoint(wall, size / 2 + width / 2 + 0.2, 0, 1);
            floor = rectOf(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
        } else {
            placement = { position: [size / 2, size / 2], turns: frame.facingAlong(-1) };
            floor = footprintOf(placement, [width + 0.4, 0.9]);
        }
        if (!context.placement.claim(floor, { borderMargin: 0 })) return;

        addVideoScreen(context, placement, width);
        const [fx, fz] = forwardOf(placement.turns);
        for (const distance of [3.6, 5.6])
            for (const lateral of [-1.6, 1.6]) {
                if (random.chance(0.15)) continue;

                const bench: PropPlacement = {
                    position: [
                        placement.position[0] + fx * distance + fz * lateral,
                        placement.position[1] + fz * distance - fx * lateral,
                    ],
                    turns: ((placement.turns + 2) % 4) as QuarterTurns,
                };
                if (context.placement.claim(footprintOf(bench, [2.2, 0.8]))) addGalleryBench(context, bench, 2.2);
            }
    },
};

/**
 * An enfilade: a string of three small cabinets in a row down the middle of the chunk, their doorways
 * lined up so the eye runs through all of them, a small picture or two on every wall, a bench in each,
 * and a passage either side of the row.
 */
const cabinetEnfilade: Archetype = {
    zone: 'gallery',
    label: 'Enfilade of cabinets',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const [near, far] = [4, size - 4];
        const cuts = [2, 6, 10, 14].map((cut) => (cut * size) / 16);
        const middle = size / 2;
        const doorway = { start: middle - 0.8, end: middle + 0.8, height: 3 };
        for (const across of [near, far]) {
            buildInteriorWall(context, frame.point(cuts[0], across), frame.point(cuts[3], across));
            context.placement.reserve(frame.rect([cuts[0] - 0.1, cuts[3] + 0.1], [across - 0.12, across + 0.12]));
        }
        for (const cut of cuts) {
            buildInteriorWall(context, frame.point(cut, near), frame.point(cut, far), { openings: [doorway] });
            context.placement.reserve(frame.rect([cut - 0.12, cut + 0.12], [near, far]));
        }
        context.placement.reserve(frame.rect([cuts[0] - 1, cuts[3] + 1], [middle - 0.9, middle + 0.9]));
        // A picture on a face of an interior wall: `along` and `across` are where it hangs, `turns` where it looks.
        const hang = (along: number, across: number, turns: QuarterTurns, width: number): void => {
            const subject = random.pick(paintingSubjects);
            const bottom = 1.6 - width / paintingAspect[subject] / 2;
            context.withFrame({ position: frame.point(along, across), turns }, () =>
                drawPainting(context.mesh, subject, width, bottom, random.pick(['gold', 'teak'] as const)),
            );
            context.addSight(frame.point(along, across), width / 2);
        };
        const face = 0.074;
        for (let cabinet = 0; cabinet < 3; cabinet++) {
            const [from, to] = [cuts[cabinet], cuts[cabinet + 1]];
            const centre = (from + to) / 2;
            hang(centre + random.range(-0.4, 0.4), near + face, frame.facingAcross(1), random.range(0.7, 1.3));
            hang(centre + random.range(-0.4, 0.4), far - face, frame.facingAcross(-1), random.range(0.7, 1.3));
            for (const offset of [-2.2, 2.2]) {
                if (random.chance(0.3)) continue;

                hang(from + face, middle + offset, frame.facingAlong(1), random.range(0.6, 1));
                hang(to - face, middle + offset, frame.facingAlong(-1), random.range(0.6, 1));
            }
            const bench: PropPlacement = {
                position: frame.point(centre, middle + 2.4),
                turns: frame.facingAcross(1),
            };
            if (context.placement.claim(footprintOf(bench, [1.8, 0.8]))) addGalleryBench(context, bench, 1.6);
            addBacklitCeiling(context, frame.rect([from + 0.4, to - 0.4], [near + 0.4, far - 0.4]), ceilingHeight, {
                glass: 'backlitLaylight',
                frame: 'galleryWhite',
                strength: 0.9,
            });
        }
        for (const [across, turns] of [
            [near - face, frame.facingAcross(-1)],
            [far + face, frame.facingAcross(1)],
        ] as const)
            for (const along of [5, 11]) hang((along * size) / 16, across, turns, random.range(0.8, 1.4));
        for (const across of [near / 2, size - near / 2])
            for (const along of [4, 8, 12])
                addGallerySpot(context, frame.point((along * size) / 16, across), ceilingHeight, 6);
        for (const along of [1, size - 1]) addGallerySpot(context, frame.point(along, middle), ceilingHeight, 6);
    },
};

/**
 * A print room: low light and glass-topped cases of prints in rows, plan chests of pale oak along the walls,
 * a spot over every case and small framed sheets hung beside the chests.
 */
const printRoom: Archetype = {
    zone: 'gallery',
    label: 'Print room',
    weight: 1.4,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const acrossRows = random.pick([[0], [-2.4, 2.4]] as const);
        for (const along of [4.6, 8, 11.4])
            for (const across of acrossRows) {
                const placement: PropPlacement = {
                    position: frame.point(along, size / 2 + across),
                    turns: frame.axis === 'x' ? 0 : 1,
                };
                if (!context.placement.claim(footprintOf(placement, [2.2, 1.3]))) continue;

                addPrintCase(context, placement, paintingSubjects, 1.8);
                addGallerySpot(context, placement.position, ceilingHeight, 7);
            }
        alongSolidWalls(context, 2.4, [1.2, 0.9], (position, turns) => {
            if (random.chance(0.75)) addPlanChest(context, { position, turns }, 1.2);
        });
        hangPaintings(context, random, {
            count: random.integer(4, 7),
            frame: 'galleryBlack',
            width: [0.35, 0.7],
            centre: random.range(1.5, 1.75),
        });
    },
};

export const galleryModernArchetypes = {
    installationHall,
    quietRoom,
    blackBox,
    cabinetEnfilade,
    printRoom,
} satisfies Record<string, Archetype>;
