import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addBarrelVault, addVaultRib, type VaultSurface } from '../../construction/elements/vaults';
import { addCastColumn, addGalleryBench, addStanchionRope } from '../../construction/props/galleryProps';
import { addBanquette, addReceptionDesk } from '../../construction/props/grandProps';
import { addStatue, drawPainting, modernFrames } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { type PaintingSubject, paintingAspect } from '../../materials/textures/paintingTexture';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import {
    abstractSubjects,
    addArtwork,
    classicSubjects,
    hangPainting,
    hangPaintings,
    surrealSubjects,
} from '../artworks';
import type { Archetype } from './archetype';
import { benchBeforeWall, dressWalls, hangInLine, hangLabelled, solidSpans, vastSubjects } from './galleryKit';
import { addSkylightWell } from './galleryVaults';
import { buildArcadedWall, type InsetHall, rankOf } from './grandKit';
import { buildStairHall } from './levels';
import { axisFrame, claimFreeSpot, footprintOf, preferredAxis, solidSides, twinsIn } from './recipes';

/** What a white cube shows, one thing at a time and nothing else in the room. */
const whiteCubeShows = {
    /** One subject painted again and again, canvas after canvas of one size along every wall, and a bench to look from. */
    series: (context) => {
        const { random, size } = context;
        const recent = random.chance(0.6);
        const subject = random.pick(recent ? abstractSubjects : [...surrealSubjects, ...classicSubjects]);
        const width = Math.min(2.4, 2.4 * paintingAspect[subject]);
        const frame = recent ? random.pick(modernFrames) : random.pick(['galleryDarkOak', 'gold'] as const);
        for (const side of sides)
            for (const [from, to] of solidSpans(context, side, 0.5)) {
                const count = Math.floor((to - from) / (width + 0.9));
                const pitch = (to - from) / count;
                for (let variant = 0; variant < count; variant++)
                    hangLabelled(context, side, from + (variant + 0.5) * pitch, {
                        subject,
                        width,
                        frame,
                        centre: 1.65,
                        variant,
                    });
            }
        const bench = { position: [size / 2, size / 2] as Vec2, turns: random.pick([0, 1] as const) };
        if (context.placement.claim(footprintOf(bench, [2.4, 0.8]))) addGalleryBench(context, bench, 2.4);
    },
    /** One piece in the middle of the floor, and nothing on the walls. */
    piece: (context) => {
        addArtwork(context, context.random, 'colossal', { clearance: 1, margin: 4.4 }) ||
            addArtwork(context, context.random, 'large', { clearance: 1, margin: 4.4 });
    },
    /** Pictures no bigger than a hand in one line round all four walls, and a bare floor. */
    line: (context) => {
        const subject = context.random.pick(['monochrome', 'squares', 'targets', 'moon', 'portrait'] as const);
        hangInLine(context, 0.8, { subject, width: 0.24, frame: 'galleryBlack' });
    },
} as const satisfies Record<string, (context: ChunkContext) => void>;

/**
 * A white cube: bare white walls, a pale floor, a laylight over the whole ceiling lighting it evenly from
 * nowhere, and one show in it: a series of canvases, a single piece, or a line of tiny pictures.
 */
const whiteCube: Archetype = {
    zone: 'gallery',
    label: 'White cube',
    weight: 2.5,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        dressWalls(
            context,
            random.pick(['galleryWhite', 'galleryWhite', 'galleryGrey', 'galleryLilac', 'galleryBlue', 'galleryOchre']),
        );
        addBacklitCeiling(context, rectOf(1.2, 1.2, size - 1.2, size - 1.2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
        whiteCubeShows[random.weighted({ series: 3, piece: 2.5, line: 1.5 })](context);
    },
};

/**
 * Hangs the edge wall at `side` from the floor to near the ceiling in columns of frames, a big canvas at
 * the foot of each and smaller ones above it, no two the same; returns how many went up.
 */
const hangSalonWall = (context: ChunkContext, random: SeededRandom, side: Side): number => {
    const { size, ceilingHeight } = context;
    let hung = 0;
    for (let along = 0.9; along < size - 0.9; ) {
        const column = random.range(0.9, 1.7);
        const middle = along + column / 2;
        along += column + 0.3;
        let floor = 0.55;
        for (let row = 0; row < 7; row++) {
            const width = row === 0 ? column : column * random.range(0.55, 1);
            const subject = random.pick(classicSubjects);
            const height = width / paintingAspect[subject];
            const trim = Math.max(0.05, width * 0.06);
            const frame = random.pick(['gold', 'gold', 'teak'] as const);
            if (floor + height + trim > ceilingHeight - 0.3) break;

            const centre = floor + height / 2;
            if (!hangPainting(context, side, middle, { subject, width, frame, centre, above: row > 0 })) break;

            hung++;
            floor += height + trim * 2 + 0.12;
        }
    }
    return hung;
};

/**
 * A salon hang: walls covered from skirting to cornice with gilt frames of every size, in the old way, a
 * laylight over the middle of the room and velvet banquettes back to back under it to sit and look.
 */
const salonHang: Archetype = {
    zone: 'gallery',
    label: 'Salon hang',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        dressWalls(
            context,
            random.pick(['grandBlueDamask', 'gallerySalonRed', 'gallerySalonGreen', 'grandSilkRose', 'galleryOxblood']),
        );
        addBacklitCeiling(context, rectOf(3.2, 3.2, size - 3.2, size - 3.2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'gold',
            strength: 1,
        });
        const walls = random.shuffle(sides.filter((side) => context.info.edges[side].shape.kind !== 'open'));
        for (const side of walls.slice(0, 3)) hangSalonWall(context, random, side);
        for (const along of [size / 2 - 2.2, size / 2 + 2.2])
            for (const sign of [-1, 1] as const) {
                const across = size / 2 + sign * 0.34;
                if (context.placement.claim(frame.rect([along - 1.2, along + 1.2], [across - 0.3, across + 0.3])))
                    addBanquette(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAcross(sign) },
                        2.4,
                    );
            }
        if (random.chance(0.5))
            hangPaintings(context, random, { count: 2, frame: 'gold', width: [0.5, 0.9], centre: 4.4 });
    },
};

/** A rope on stanchions along the foot of a canvas on `side`, and benches farther back to sit before it. */
const guardCanvas = (context: ChunkContext, side: Side, along: number, width: number): void => {
    const [ax, , az] = wallFacePoint(side, along - width / 2 + 1.4, 0, 1.7);
    const [bx, , bz] = wallFacePoint(side, along + width / 2 - 1.4, 0, 1.7);
    const strip = rectOf(
        Math.min(ax, bx) - 0.3,
        Math.min(az, bz) - 0.3,
        Math.max(ax, bx) + 0.3,
        Math.max(az, bz) + 0.3,
    );
    if (context.placement.claim(strip)) addStanchionRope(context, [ax, az], [bx, bz]);
    for (const offset of [-2.2, 2.2]) benchBeforeWall(context, side, along + offset, 4.6, 2.2);
};

/**
 * A hall of vast canvases: a history painting nine or ten metres across fills a wall, or both faces of a
 * screen wall down the middle, hung from just above the floor to under a roof half as high again as a room.
 * A rope on brass stanchions keeps a pace off it, and benches face it from farther back.
 */
const greatCanvas: Archetype = {
    zone: 'gallery',
    label: 'Hall of vast canvases',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10, 11]));
        const ceiling = context.ceilingHeight;
        addBacklitCeiling(context, rectOf(2.4, 2.4, size - 2.4, size - 2.4), ceiling, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1.1,
        });
        const fitted = (width: number, subject: PaintingSubject) =>
            Math.min(width, (ceiling - 2) * paintingAspect[subject]);
        let hung = 0;
        for (const side of random.shuffle(solidSides(context))) {
            if (hung >= 2) break;

            const subject = random.pick(vastSubjects);
            const width = fitted(random.range(8.5, 11), subject);
            const centre = 0.9 + width * 0.06 + width / paintingAspect[subject] / 2;
            if (width < 7.5 || !hangPainting(context, side, size / 2, { subject, width, frame: 'gold', centre }))
                continue;

            guardCanvas(context, side, size / 2, width);
            hung++;
        }
        if (hung > 0 && !random.chance(0.3)) return;

        const frame = axisFrame(preferredAxis(context));
        if (!context.placement.claim(frame.rect([2.4, size - 2.4], [size / 2 - 0.6, size / 2 + 0.6]))) return;

        buildInteriorWall(context, frame.point(2.6, size / 2), frame.point(size - 2.6, size / 2), { thickness: 0.32 });
        for (const sign of [-1, 1] as const) {
            const subject = random.pick(vastSubjects);
            const width = fitted(random.range(8, 9.4), subject);
            const position = frame.point(size / 2, size / 2 + sign * 0.164);
            context.withFrame({ position, turns: frame.facingAcross(sign) }, () =>
                drawPainting(context.mesh, subject, width, 0.9 + width * 0.06, 'gold'),
            );
            const rope = (along: number): Vec2 => frame.point(along, size / 2 + sign * 1.9);
            const [from, to] = [size / 2 - width / 2 + 1.2, size / 2 + width / 2 - 1.2];
            if (
                context.placement.claim(
                    frame.rect([from, to], [size / 2 + sign * 1.9 - 0.3, size / 2 + sign * 1.9 + 0.3]),
                )
            )
                addStanchionRope(context, rope(from), rope(to));
            for (const offset of [-2, 2]) {
                const bench = {
                    position: frame.point(size / 2 + offset, size / 2 + sign * 4.4),
                    turns: frame.facingAcross(-sign as 1 | -1),
                };
                if (context.placement.claim(footprintOf(bench, [2.2, 0.8]))) addGalleryBench(context, bench, 2.2);
            }
        }
    },
};

const sculptureWalls: InsetHall = { inset: 2.5, springing: 5 };

/**
 * A sculpture hall: a barrel-vaulted hall eleven metres wide under a glazed slot down its crown, its two
 * long walls faced with blind arches and a statue on a plinth standing in each, a colossal figure on the axis.
 */
const sculptureHall: Archetype = {
    zone: 'gallery',
    label: 'Sculpture hall',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const { inset, springing } = sculptureWalls;
        const radius = size / 2 - inset;
        const slot = 1.2;
        context.raiseCeiling(springing + radius + 0.9);
        const wall = random.pick(['galleryWhite', 'galleryGrey', 'limestone'] as const);
        dressWalls(context, wall, springing + 0.2);
        const bays = 5;
        const stone = random.pick(['marbleStatuary', 'bronze'] as const);
        for (const index of [0, 1] as const) {
            const centres = buildArcadedWall(context, frame, sculptureWalls, index, {
                bays,
                springHeight: 3.2,
                material: 'limestone',
                finish: { lower: wall, upper: wall, wainscotHeight: 0 },
                doorWidth: 2,
                doorHeight: 3,
            });
            const sign = index === 0 ? 1 : -1;
            const across = index === 0 ? inset + 0.95 : size - inset - 0.95;
            for (const along of centres.slice(0, -1).filter((_, each) => each % 2 === index)) {
                const position = frame.point(along, across);
                if (!context.placement.claim(rectAround(position, 0.6))) continue;

                addStatue(
                    context,
                    { position, turns: frame.facingAcross(sign) },
                    {
                        pose: random.pick(['standing', 'reaching', 'mourning', 'armsOpen'] as const),
                        material: stone,
                        plinth: 'marbleBlack',
                        plinthHeight: random.range(0.5, 1),
                    },
                );
            }
        }
        const surface: VaultSurface = { springHeight: springing, radius, centre: size / 2 };
        addBarrelVault(context, frame.rect([0, size], [inset, size - inset]), frame.axis, {
            springHeight: springing,
            material: 'galleryWhite',
            slot,
        });
        for (let along = size / bays; along < size - 0.5; along += size / bays)
            addVaultRib(context, frame.axis, {
                ...surface,
                along,
                width: 0.5,
                drop: 0.2,
                material: 'galleryWhite',
                slot,
            });
        addSkylightWell(
            context,
            frame,
            [0.4, size - 0.4],
            slot,
            springing + Math.sqrt(radius * radius - slot * slot) - 0.1,
        );
        // A turned hall keeps its floor for its crowd, with no beast or great head among them.
        if (!context.info.record.turned && !addArtwork(context, random, 'colossal', { clearance: 1.6 }))
            addArtwork(context, random, 'large', { clearance: 1.4 });
        rankOf(context, 2, [1.1, 0.4], (placement) => addGalleryBench(context, placement, 2.2), 0.8);
    },
};

/** What stands in the middle of a cast court, all of it in white plaster. */
const castCourtWorks = {
    /** One column too tall for any roof, cast in two lengths that stand side by side. */
    column: (context) => {
        const { size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const [along, part] of [
            [size / 2 - 2.7, 'foot'],
            [size / 2 + 2.7, 'head'],
        ] as const) {
            const position = frame.point(along, size / 2);
            if (context.placement.claim(rectAround(position, 2)))
                addCastColumn(context, { position, turns: 0 }, ceilingHeight - 0.9, { radius: 1.1, part });
        }
    },
    /** One man in a coat with his suitcase, cast twelve times over, standing in ranks and looking one way. */
    ranks: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const turns = frame.facingAlong(random.pick([-1, 1]));
        const alike = twinsIn(context, 0.7);
        for (const along of [-2.7, -0.9, 0.9, 2.7])
            for (const across of [-2, 0, 2]) {
                const position = frame.point(size / 2 + along, size / 2 + across);
                if (!context.placement.claim(rectAround(position, 0.5))) continue;

                alike(() =>
                    addStatue(
                        context,
                        { position, turns },
                        {
                            pose: 'standing',
                            outfit: { hand: 1, hat: 'brim', garment: 'coat', held: 'suitcase' },
                            material: 'plasterCast',
                            plinth: 'plasterCast',
                            plinthStyle: 'plain',
                            plinthHeight: 0.4,
                        },
                    ),
                );
            }
    },
} as const satisfies Record<string, (context: ChunkContext) => void>;

/**
 * A cast court: a hall two storeys high where the old masters' work stands in white plaster, as a museum once
 * copied what it could not carry home: a great column in two lengths, or one traveller twelve times over.
 */
const castCourt: Archetype = {
    zone: 'gallery',
    label: 'Cast court',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        context.raiseCeiling(random.pick([9, 11]));
        addBacklitCeiling(context, rectOf(2, 2, size - 2, size - 2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1.1,
        });
        castCourtWorks[random.weighted({ column: 1, ranks: 1.4 })](context);
    },
};

/**
 * A museum atrium: a tall hall built round its stair, which climbs to every way out above, an information
 * desk by the door and a colossal piece standing in the floor's middle.
 */
const museumAtrium: Archetype = {
    zone: 'gallery',
    label: 'Museum atrium',
    weight: 0.7,
    connector: 1,
    build: (context) => {
        const { random } = context;
        buildStairHall(context);
        const spot = claimFreeSpot(context, random, [1.4, 0.7], { clearance: 0.9 });
        if (spot) addReceptionDesk(context, { position: spot, turns: random.pick([0, 1, 2, 3] as const) }, 2.6);
        addArtwork(context, random, 'colossal', { clearance: 1.6 });
    },
};

export const galleryArchetypes = {
    whiteCube,
    salonHang,
    greatCanvas,
    sculptureHall,
    castCourt,
    museumAtrium,
} satisfies Record<string, Archetype>;
