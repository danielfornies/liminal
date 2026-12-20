import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, addBacklitWindow } from '../../construction/elements/backlit';
import { polar } from '../../construction/elements/organic';
import { addRoundRoom } from '../../construction/elements/rotunda';
import { addGalleryBench, addGallerySpot, addVideoScreen } from '../../construction/props/galleryProps';
import { drawPainting } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { abstractSubjects } from '../artworks';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { addRoofTruss, dressFloor, dressWalls } from './galleryKit';
import { addHugePiece } from './galleryPieces';
import { axisFrame, claimFreeSpot, preferredAxis } from './recipes';

/** The metres a turbine hall rises: far above any door, so its far end is lost in the haze. */
const turbineHeights = [16, 18, 20] as const;

/**
 * A turbine hall: a hall of raw concrete and steel as high as a block of flats, steel trusses across its
 * roof, a long strip of glass down the middle of it, tall narrow windows high in the walls, a bridge
 * crossing high overhead, and one gigantic work taking all the floor: a sun hung in the dust, a crack opened
 * the length of the concrete, or something too big for any door.
 */
const turbineHall: Archetype = {
    zone: 'gallery',
    label: 'Turbine hall',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick(turbineHeights));
        const ceiling = context.ceilingHeight;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        dressFloor(context, 'polishedConcrete');
        dressWalls(context, random.pick(['galleryRawConcrete', 'boardConcrete', 'galleryCharcoal']));
        for (const along of [2, 6, 10, 14]) addRoofTruss(context, frame, along, ceiling, 2.2);
        addBacklitCeiling(context, frame.rect([0.4, size - 0.4], [middle - 2.6, middle + 2.6]), ceiling, {
            glass: 'backlitPanes',
            frame: 'metalDark',
            strength: 7,
        });
        for (const side of frame.acrossSides)
            for (const along of [2, 8, 13.5])
                addBacklitWindow(context, side, [along, along + 0.9], [ceiling - 9, ceiling - 2.5], {
                    glass: 'backlitPanes',
                    frame: 'metalDark',
                    strength: 3,
                });
        const bridge = ceiling - 5;
        const [a, b] = [frame.point(middle - 0.6, 0.4), frame.point(middle + 0.6, size - 0.4)];
        context.mesh.box(
            'metalDark',
            [Math.min(a[0], b[0]), bridge - 0.3, Math.min(a[1], b[1])],
            [Math.max(a[0], b[0]), bridge, Math.max(a[1], b[1])],
        );
        for (const edge of [-0.6, 0.6]) {
            const [ra, rb] = [frame.point(middle + edge, 0.4), frame.point(middle + edge, size - 0.4)];
            context.mesh.tube('metalPaint', [ra[0], bridge + 1, ra[1]], [rb[0], bridge + 1, rb[1]], 0.03, 6);
            context.mesh.tube('metalPaint', [ra[0], bridge + 0.5, ra[1]], [rb[0], bridge + 0.5, rb[1]], 0.02, 6);
        }
        const work = random.weighted({ sun: 2.5, crack: 2, huge: 1.5 });
        if (work === 'sun') {
            const height = ceiling * 0.5;
            const radius = Math.min(5.5, ceiling * 0.3);
            const segments = 36;
            for (const sign of [-1, 1] as const) {
                const rim = (step: number): [number, number, number] => {
                    const angle = (step / segments) * Math.PI * 2;
                    const [x, z] = frame.point(middle + sign * 0.02, middle + Math.cos(angle) * radius);
                    return [x, height + Math.sin(angle) * radius, z];
                };
                const centre = frame.point(middle + sign * 0.02, middle);
                for (let step = 0; step < segments; step++)
                    context.mesh.quad(
                        'amberGlow',
                        sign > 0
                            ? [[centre[0], height, centre[1]], rim(step), rim(step + 1), [centre[0], height, centre[1]]]
                            : [
                                  [centre[0], height, centre[1]],
                                  rim(step + 1),
                                  rim(step),
                                  [centre[0], height, centre[1]],
                              ],
                        frame.axis === 'x' ? [sign, 0, 0] : [0, 0, sign],
                    );
            }
            for (const sign of [-1, 1]) {
                const [x, z] = frame.point(middle + sign * 2, middle);
                context.addLight([x, height, z], { color: 0xffb060, candela: 160, behavior: steadyLight });
            }
        } else if (work === 'crack') {
            let across = middle + random.range(-1, 1);
            let previous = frame.point(0.3, across);
            for (let along = 1.3; along <= size - 0.3; along += 1) {
                across += random.range(-0.9, 0.9);
                const next = frame.point(along, across);
                const width = 0.1 + 0.1 * Math.sin((along / size) * Math.PI);
                const [x0, z0, x1, z1] = [previous[0], previous[1], next[0], next[1]];
                const side: Vec2 = frame.axis === 'x' ? [0, width] : [width, 0];
                context.mesh.quad(
                    'galleryBlack',
                    [
                        [x0 - side[0], 0.008, z0 - side[1]],
                        [x0 + side[0], 0.008, z0 + side[1]],
                        [x1 + side[0], 0.008, z1 + side[1]],
                        [x1 - side[0], 0.008, z1 - side[1]],
                    ],
                    [0, 1, 0],
                );
                previous = next;
            }
        } else {
            addHugePiece(context, random.pick(['modern', 'surreal'] as const));
            addHugePiece(context, 'modern');
        }
    },
};

/**
 * A raw concrete tank: a round chamber of dark board-marked concrete under a flat roof, bare but for one thing,
 * a film projected on its curved wall before a ring of benches, or a single shaft of daylight falling through the
 * roof onto an installation standing in the middle of the floor.
 */
const concreteTank: Archetype = {
    zone: 'gallery',
    label: 'Concrete tank',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([7.5, 9]));
        const ceiling = context.ceilingHeight;
        const centre: Vec2 = [size / 2, size / 2];
        dressFloor(context, 'galleryRawConcrete');
        const gaps = addRoundRoom(context, { radius: 7.6, height: ceiling, inner: 'galleryRawConcrete' });
        const gapAt = (angle: number) =>
            gaps.some((gap) => {
                const middle = (gap.from + gap.to) / 2;
                return (
                    Math.abs(Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle))) <
                    (gap.to - gap.from) / 2 + 0.5
                );
            });
        if (random.chance(0.5)) {
            for (let attempt = 0; attempt < 12; attempt++) {
                const angle = random.range(0, Math.PI * 2);
                if (gapAt(angle)) continue;

                const position = polar(centre, angle, 6.9);
                if (!context.placement.claim(rectAround(position, 3.2))) continue;

                const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
                addVideoScreen(context, { position, ...facing }, 5.4);
                for (const distance of [3.6, 5.4]) {
                    const seat = polar(centre, angle, 6.9 - distance);
                    if (context.placement.claim(rectAround(seat, 1.4)))
                        addGalleryBench(context, { position: seat, ...facing }, 2.4);
                }
                break;
            }
            return;
        }
        context.ceilingHoles.push(rectAround(centre, 1.1));
        context.addDaylight(rectAround(centre, 2.2), ceiling);
        context.addBeam(rectAround(centre, 1), ceiling, 'sunShaft');
        context.placement.reserve(rectAround(centre, 2));
        addHugePiece(context, random.pick(['modern', 'surreal'] as const));
        addGallerySpot(context, polar(centre, 0, 3), ceiling, 10);
    },
};

/**
 * A brick gallery: an old warehouse of bare brick walls and oak boards under steel trusses, white partition
 * walls standing in rows down it, abstract work on both faces of every one, and daylight through tall
 * windows between the brick piers.
 */
const brickGallery: Archetype = {
    zone: 'gallery',
    label: 'Brick gallery',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([7, 8]));
        const ceiling = context.ceilingHeight;
        const frame = axisFrame(preferredAxis(context));
        dressFloor(context, random.pick(['galleryOak', 'grandOak', 'galleryDarkOak']));
        dressWalls(context, random.pick(['clubBrick', 'brickRed', 'brickDark']));
        for (const along of [3, 8, 13]) addRoofTruss(context, frame, along, ceiling, 1.4);
        for (const side of frame.acrossSides)
            for (const along of [1.6, 6.4, 11.2])
                addBacklitWindow(context, side, [along, along + 1.6], [1.2, ceiling - 1.2], {
                    glass: 'backlitPanes',
                    frame: 'metalDark',
                    strength: 2,
                });
        addBacklitCeiling(context, frame.rect([1, size - 1], [size / 2 - 1.2, size / 2 + 1.2]), ceiling, {
            glass: 'backlitLaylight',
            frame: 'metalDark',
            strength: 1.2,
        });
        for (const across of [5, 11]) {
            const [from, to] = [random.range(2.8, 4), random.range(12, 13.2)];
            if (!context.placement.claim(frame.rect([from, to], [across - 0.25, across + 0.25]), { borderMargin: 0 }))
                continue;

            buildInteriorWall(context, frame.point(from, across), frame.point(to, across), {
                thickness: 0.2,
                height: 3.8,
            });
            for (const sign of [-1, 1] as const) {
                const hung = random.integer(1, 2);
                for (let piece = 0; piece < hung; piece++) {
                    const subject = random.pick(abstractSubjects);
                    const width = random.range(1.4, 2.6);
                    const along = from + ((piece + 0.5) / hung) * (to - from);
                    context.withFrame(
                        { position: frame.point(along, across + sign * 0.104), turns: frame.facingAcross(sign) },
                        () => {
                            drawPainting(
                                context.mesh,
                                subject,
                                width,
                                Math.max(0.5, 1.7 - width / paintingAspect[subject] / 2),
                                'galleryBlack',
                            );
                        },
                    );
                    context.addSight(frame.point(along, across + sign * 0.104), width / 2);
                    addGallerySpot(context, frame.point(along, across + sign * 1.4), ceiling, 10);
                }
            }
        }
        const bench = claimFreeSpot(context, random, [1.2, 0.4], { clearance: 0.6 });
        if (bench) addGalleryBench(context, { position: bench, turns: random.pick([0, 1, 2, 3] as const) }, 2.4);
    },
};

export const galleryIndustrialArchetypes = { turbineHall, concreteTank, brickGallery } satisfies Record<
    string,
    Archetype
>;
