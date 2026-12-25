import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addGalleryBench,
    addGallerySpot,
    addGuardChair,
    addHangingThreads,
    addHeap,
    addPrintCase,
    addRepeatedObject,
    addVideoScreen,
    addWallLabel,
    type InstallationObject,
} from '../../construction/props/galleryProps';
import { drawPainting } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { classicSubjects, hangPainting, markPainting, paintingSubjects, surrealSubjects } from '../artworks';
import type { Archetype } from './archetype';
import { benchBeforeWall, hangInLine, solidSpans } from './galleryKit';
import { addHugePiece } from './galleryPieces';
import { fullRect } from './grandKit';
import { axisFrame, footprintOf, forwardOf, preferredAxis, solidSides, turnsToward } from './recipes';

/** What the small cabinets hang: old masters, and now and then a dream painted plainly among them. */
const cabinetSubjects = [...classicSubjects, ...classicSubjects, ...surrealSubjects];

/** The one work that fills an installation hall. */
const installations = {
    /** A round thicket of threads as wide as the room, with a hollow in its heart to stand in. */
    threads: (context) => {
        const middle = context.size / 2;
        const [reach, hollow] = [6.2, 3.4];
        addHangingThreads(context, [middle, middle], reach, (distance) =>
            distance < hollow ? 0.35 + Math.sqrt(hollow ** 2 - distance ** 2) : 0.35,
        );
    },
    /** Rows of one identical object from wall to wall, and one of them the wrong colour. */
    ranks: (context) => {
        const { random, size } = context;
        const kind = random.pick(['cube', 'drum', 'cone', 'sphere'] as const satisfies InstallationObject[]);
        const [many, one] = random.pick([
            ['plasticWhite', 'plasticRed'],
            ['metalDark', 'plasticWhite'],
            ['chrome', 'galleryBlack'],
        ] as const);
        const lines = [-5, -3, -1, 1, 3, 5].map((offset) => size / 2 + offset);
        const odd = random.integer(0, lines.length ** 2 - 1);
        for (const [column, x] of lines.entries())
            for (const [row, z] of lines.entries())
                if (context.placement.claim(rectAround([x, z], 0.45), { ignoreCorners: true }))
                    addRepeatedObject(context, [x, z], {
                        kind,
                        height: 0.9,
                        material: column * lines.length + row === odd ? one : many,
                    });
    },
    /** One hill of loose pigment, as wide as the room lets it be. */
    heap: (context) => {
        const middle = context.size / 2;
        if (!context.placement.claim(rectAround([middle, middle], 4.4))) return;

        const material = context.random.pick(['plasticRed', 'plasticYellow'] as const);
        addHeap(context, { position: [middle, middle], turns: 0 }, 4.3, material);
    },
    /** One block of red that all but fills the room, cut through by a passage as wide as a body. */
    block: (context) => {
        const { mesh, size, ceilingHeight } = context;
        const middle = size / 2;
        const frame = axisFrame(preferredAxis(context));
        if (!context.placement.claim(rectAround([middle, middle], 5))) return;

        for (const [from, to] of [
            [middle - 4.9, middle - 0.65],
            [middle + 0.65, middle + 4.9],
        ] as const) {
            const { x0, z0, x1, z1 } = frame.rect([middle - 4.9, middle + 4.9], [from, to]);
            mesh.box('plasticRed', [x0, 0, z0], [x1, ceilingHeight - 1.5, z1], ['bottom']);
            context.addBoxCollider({ x0, z0, x1, z1 });
        }
    },
    /** One huge form too big for any door. */
    form: (context) => {
        addHugePiece(context, 'modern');
    },
} as const satisfies Record<string, (context: ChunkContext) => void>;

/**
 * A contemporary hall: a room two storeys high under a laylight with nothing in it but one work, which takes
 * the whole floor: a thicket of threads, ranks of one object, a hill of pigment, a block with a passage cut
 * through it, or one huge form.
 */
const installationHall: Archetype = {
    zone: 'gallery',
    label: 'Installation hall',
    weight: 2.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        context.raiseCeiling(random.pick([7, 9]));
        addBacklitCeiling(context, rectOf(1.2, 1.2, size - 1.2, size - 1.2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
        installations[random.weighted({ threads: 2, ranks: 2, heap: 1.5, block: 1.5, form: 1 })](context);
    },
};

/**
 * A quiet room: one small picture hung high and alone on a wall made too big for it, a label beside it, a
 * long bench facing it across the bare floor and, in a corner, a chair where the guard sits.
 */
const quietRoom: Archetype = {
    zone: 'gallery',
    label: 'Quiet room',
    weight: 1.2,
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
            const subject = random.pick(cabinetSubjects);
            const bottom = 1.6 - width / paintingAspect[subject] / 2;
            context.withFrame({ position: frame.point(along, across), turns }, () =>
                drawPainting(context.mesh, subject, width, bottom, random.pick(['gold', 'teak'] as const)),
            );
            markPainting(context, frame.point(along, across), width / 2, subject);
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
 * A print room: low light, two rows of glass-topped cases down the room with a spot over each, and small sheets
 * in one line round the walls, every one of them a print of the same thing.
 */
const printRoom: Archetype = {
    zone: 'gallery',
    label: 'Print room',
    weight: 1,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const subject = random.pick(paintingSubjects);
        for (const along of [3.2, 6.4, size - 6.4, size - 3.2])
            for (const across of [-2.6, 2.6]) {
                const placement: PropPlacement = {
                    position: frame.point(along, size / 2 + across),
                    turns: frame.axis === 'x' ? 0 : 1,
                };
                if (!context.placement.claim(footprintOf(placement, [2.2, 1.3]))) continue;

                addPrintCase(context, placement, [subject], 1.8);
                addGallerySpot(context, placement.position, ceilingHeight, 7);
            }
        hangInLine(context, 1.2, { subject, width: 0.45, frame: 'galleryBlack' });
    },
};

export const galleryModernArchetypes = {
    installationHall,
    quietRoom,
    blackBox,
    cabinetEnfilade,
    printRoom,
} satisfies Record<string, Archetype>;
