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

export const galleryIndustrialArchetypes = { concreteTank, brickGallery } satisfies Record<string, Archetype>;
