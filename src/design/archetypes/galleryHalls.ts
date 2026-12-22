import { wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { polar } from '../../construction/elements/organic';
import {
    addDome,
    addDomeRibs,
    addRoundRoom,
    openCeilingOverCircle,
    type RoundRoomGap,
} from '../../construction/elements/rotunda';
import { addColumn } from '../../construction/elements/structure';
import {
    addCurvedBarrier,
    addGalleryBench,
    addGallerySpot,
    addGuardChair,
    addStanchionRope,
} from '../../construction/props/galleryProps';
import { addStatue, drawPainting } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { classicSubjects, hangPainting, hangPaintings, markPainting } from '../artworks';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { dressFloor, dressWalls, hangOnCurve, vastSubjects } from './galleryKit';
import { fullRect, scatter } from './grandKit';
import { axisFrame, claimFreeSpot, preferredAxis } from './recipes';

/** Whether `angle` round a round room lies clear of every one of its `gaps`, to within `margin` radians. */
const clearOfGaps = (gaps: readonly RoundRoomGap[], angle: number, margin: number): boolean =>
    !gaps.some((gap) => {
        const middle = (gap.from + gap.to) / 2;
        const offset = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));
        return Math.abs(offset) <= (gap.to - gap.from) / 2 + margin;
    });

/**
 * A round hall under a dome with an oculus open to the sky: a ring of marble columns, statues on plinths
 * between them, a canvas on the wall in each sector the doors leave, and a colossal figure on a round plinth in the middle with
 * benches turned towards it.
 */
const rotunda: Archetype = {
    zone: 'gallery',
    label: 'Rotunda',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10]));
        const ceiling = context.ceilingHeight;
        const centre: Vec2 = [size / 2, size / 2];
        const radius = 7.6;
        dressFloor(context, random.pick(['marbleChecker', 'grandBlackMarbleFloor', 'marbleWhite', 'grandParquetPale']));
        const gaps = addRoundRoom(context, {
            radius,
            height: ceiling,
            inner: random.pick(['galleryWhite', 'palaceWall', 'galleryLilac', 'grandStripe', 'galleryWhite']),
            wainscot: { material: 'marbleWhite', height: 1.1 },
        });
        const rise = random.range(3.6, 4.6);
        const oculus = random.range(1.2, 1.8);
        const collarTop = ceiling + rise + 1.2;
        openCeilingOverCircle(context, radius + 0.2, ceiling);
        const painted = random.chance(0.6);
        addDome(context, centre, radius - 0.2, [ceiling, rise], {
            oculus,
            collarTop,
            rings: 10,
            material: painted ? 'grandCeilingBlue' : 'galleryWhite',
        });
        context.withDetail('domeRibs', () =>
            addDomeRibs(context, centre, radius - 0.2, [ceiling, rise], {
                oculus,
                meridians: 16,
                hoops: 3,
                material: painted ? 'gold' : 'limestone',
            }),
        );
        context.mesh.torus('gold', [centre[0], ceiling + 0.03, centre[1]], radius - 0.22, 0.09, { axis: 'y' });
        context.mesh.disc('sky', centre, [0, oculus], collarTop, 'down');
        context.addDaylight(rectAround(centre, 2.4), collarTop - 1);
        context.addDaylight(rectAround(centre, 6), ceiling - 1);
        context.mesh.torus('marbleWhite', [centre[0], ceiling - 0.3, centre[1]], radius - 0.45, 0.22, { axis: 'y' });
        const wall = radius - 0.2;
        const sectors = 12;
        const offset = random.range(0, Math.PI * 2);
        const sectorAngle = (sector: number) => offset + (sector / sectors) * Math.PI * 2;
        for (let sector = 0; sector < sectors; sector++) {
            const width = random.range(1.8, 2.4);
            const angle = sectorAngle(sector + 0.5);
            if (!clearOfGaps(gaps, angle, width / 2 / wall + 0.06)) continue;

            hangOnCurve(context, centre, wall, angle, {
                subject: random.pick(classicSubjects),
                width,
                frame: random.pick(['gold', 'gold', 'galleryDarkOak'] as const),
                bottom: random.range(0.9, 1.4),
            });
            if (ceiling >= 9.5 && sector % 2 === 0)
                hangOnCurve(context, centre, wall, angle, {
                    subject: random.pick(classicSubjects),
                    width: 2.2,
                    frame: 'gold',
                    bottom: 4.3,
                });
        }
        for (let sector = 0; sector < sectors; sector++) {
            const angle = sectorAngle(sector);
            if (!clearOfGaps(gaps, angle, 0.12)) continue;

            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            const column = polar(centre, angle, 5.5);
            const position = polar(centre, angle, 6.5);
            if (sector % 2 === 1) {
                if (context.placement.claim(rectAround(column, 0.8)))
                    addColumn(context, column, { style: 'round', radius: 0.32, material: 'marbleWhite' });
            } else if (sector % 4 === 0 && context.placement.claim(rectAround(position, 0.8)))
                addStatue(
                    context,
                    { position, ...facing },
                    {
                        pose: random.pick(['standing', 'standing', 'mourning', 'reaching', 'armsOpen'] as const),
                        material: random.pick(['marbleStatuary', 'marbleStatuary', 'bronze', 'alabaster'] as const),
                        plinth: 'marbleWhite',
                        plinthHeight: random.range(0.7, 1.2),
                        scale: random.range(1, 1.25),
                    },
                );
        }
        if (context.placement.claim(rectAround(centre, 1.6)))
            addStatue(
                context,
                { position: centre, turns: 0 },
                {
                    pose: random.pick(['armsOpen', 'reaching', 'standing'] as const),
                    material: random.pick(['marbleStatuary', 'bronze'] as const),
                    plinth: 'marbleWhite',
                    plinthStyle: 'round',
                    plinthHeight: 1.4,
                    scale: 2,
                },
            );
        for (let seat = 0; seat < 4; seat++) {
            const angle = offset + (seat / 4) * Math.PI * 2 + Math.PI / 4;
            const position = polar(centre, angle, 3.6);
            const placement = { position, ...facingAlong([Math.cos(angle), Math.sin(angle)]) };
            if (context.placement.claim(rectAround(position, 1.3))) addGalleryBench(context, placement, 2.2);
        }
    },
};

/**
 * The room of the one famous small picture: a portrait no bigger than a window-pane behind glass, on a dark
 * panel in a freestanding wall, a curved brass barrier before it and rope queues snaking back across the
 * floor towards it. The ropes are empty and nobody is there. Its other face holds a vast dark canvas.
 */
const smallMasterpiece: Archetype = {
    zone: 'gallery',
    label: 'Room of the small picture',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(7);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        addBacklitCeiling(context, rectOf(1.4, 1.4, size - 1.4, size - 1.4), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
        dressFloor(context, random.pick(['grandParquet', 'grandParquetPale', 'galleryOak']));
        dressWalls(context, random.pick(['galleryBlue', 'galleryCharcoal', 'galleryOxblood', 'galleryGreen']));
        const half = 3.2;
        if (
            !context.placement.claim(frame.rect([middle - half, middle + half], [middle - 0.3, middle + 0.3]), {
                borderMargin: 0,
            })
        )
            return;

        buildInteriorWall(context, frame.point(middle - half, middle), frame.point(middle + half, middle), {
            thickness: 0.5,
            height: 4.2,
        });
        const front = random.pick([-1, 1] as const);
        const back = -front as 1 | -1;
        const face = (sign: 1 | -1): Vec2 => frame.point(middle, middle + sign * 0.254);
        context.withFrame({ position: face(front), turns: frame.facingAcross(front) }, () => {
            const { mesh } = context;
            mesh.quad(
                'galleryCharcoal',
                [
                    [-1.3, 0.2, 0.004],
                    [1.3, 0.2, 0.004],
                    [1.3, 3.1, 0.004],
                    [-1.3, 3.1, 0.004],
                ],
                [0, 0, 1],
                [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                ],
            );
            drawPainting(mesh, 'portrait', 0.56, 1.2, 'galleryDarkOak');
            mesh.box('glass', [-0.4, 1.1, 0.075], [0.4, 2.05, 0.09], ['bottom']);
            mesh.box('brass', [-0.42, 1.08, 0.07], [0.42, 1.1, 0.1]);
            mesh.box('brass', [-0.42, 2.05, 0.07], [0.42, 2.07, 0.1]);
        });
        markPainting(context, face(front), 1, 'portrait');
        context.withFrame({ position: face(back), turns: frame.facingAcross(back) }, () => {
            const subject = random.pick(vastSubjects);
            const width = 5;
            drawPainting(context.mesh, subject, width, 1.1, 'gold');
        });
        const [fx, fz] = frame.point(0, front);
        const [ox, oz] = frame.point(0, 0);
        const towards = Math.atan2(fz - oz, fx - ox);
        const focus = frame.point(middle, middle + front * 0.3);
        addCurvedBarrier(context, focus, 2.1, [towards - 0.85, towards + 0.85]);
        for (let row = 0; row < 3; row++) {
            const across = middle + front * (3.1 + row * 0.95);
            const [from, to] = row % 2 === 0 ? [middle - 2.6, middle + 1.8] : [middle - 1.8, middle + 2.6];
            if (context.placement.claim(frame.rect([from - 0.3, to + 0.3], [across - 0.3, across + 0.3])))
                addStanchionRope(context, frame.point(from, across), frame.point(to, across));
        }
        hangPaintings(context, random, {
            count: random.integer(3, 5),
            frame: 'gold',
            width: [0.8, 1.6],
            subjects: classicSubjects,
        });
        const chair = frame.point(middle + 4.6, middle + back * 3.6);
        if (context.placement.claim(rectAround(chair, 0.6)))
            addGuardChair(context, { position: chair, turns: frame.facingAcross(front) });
    },
};

/**
 * A room of dark paintings: oxblood or bottle-green walls, black boards, a ceiling nobody lights and a spot over every
 * canvas, so the gilt frames glow in the gloom and the pictures themselves hardly show. A bench or two, and in the
 * middle a black marble figure.
 */
const darkRoom: Archetype = {
    zone: 'gallery',
    label: 'Room of dark paintings',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([6.5, 7.5]));
        dressFloor(context, random.pick(['grandEbony', 'galleryDarkOak']));
        context.mesh.level('galleryCharcoal', fullRect(context), context.ceilingHeight - 0.01, 'down');
        dressWalls(context, random.pick(['galleryOxblood', 'galleryGreen', 'galleryCharcoal', 'galleryBlack']));
        const walls = random.shuffle(sides.filter((side) => context.info.edges[side].shape.kind !== 'open'));
        let hung = 0;
        for (let attempt = 0; attempt < 40 && hung < 11; attempt++) {
            const side = random.pick(walls);
            const subject = random.pick(classicSubjects);
            const width = random.range(0.9, 2.2);
            const along = random.range(1.8 + width / 2, size - 1.8 - width / 2);
            const height = width / paintingAspect[subject];
            if (
                !hangPainting(context, side, along, {
                    subject,
                    width,
                    frame: 'gold',
                    centre: 1.5 + Math.min(0.4, height * 0.1),
                })
            )
                continue;

            hung++;
            const [x, , z] = wallFacePoint(side, along, 0, 1.3);
            addGallerySpot(context, [x, z], context.ceilingHeight, 14);
        }
        const spot = claimFreeSpot(context, random, [0.6, 0.6], { clearance: 1.2 });
        if (spot) {
            addStatue(
                context,
                { position: spot, turns: random.pick([0, 1, 2, 3] as const) },
                {
                    pose: random.pick(['mourning', 'coveringEyes', 'standing'] as const),
                    material: 'marbleBlack',
                    plinth: 'basalt',
                    plinthHeight: 0.9,
                    scale: 1.1,
                },
            );
            addGallerySpot(context, spot, context.ceilingHeight, 18);
        }
        scatter(context, 2, [1.1, 0.4], (placement) => addGalleryBench(context, placement, 2.2), 0.8);
    },
};

export const galleryHallArchetypes = {
    rotunda,
    smallMasterpiece,
    darkRoom,
} satisfies Record<string, Archetype>;
