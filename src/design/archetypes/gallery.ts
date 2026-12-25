import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addGallery, gallerySides } from '../../construction/elements/galleries';
import { addBarrelVault, addVaultRib, type VaultSurface } from '../../construction/elements/vaults';
import { addCastColumn, addGalleryBench, addStanchionRope } from '../../construction/props/galleryProps';
import { addBanquette, addReceptionDesk } from '../../construction/props/grandProps';
import { addColossalHead, addStatue, drawPainting, modernFrames } from '../../construction/props/sculptureProps';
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
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { benchBeforeWall, dressWalls, hangLabelled, vastSubjects } from './galleryKit';
import { addSkylightWell } from './galleryVaults';
import { alongSolidWalls, buildArcadedWall, type InsetHall, scatter } from './grandKit';
import { buildStairHall } from './levels';
import { axisFrame, claimFreeSpot, footprintOf, preferredAxis, solidSides } from './recipes';

/**
 * A white cube: bare white walls, a pale floor, a laylight over the whole ceiling lighting it evenly from
 * nowhere, a few paintings, old or recent, spaced far apart with a label beside each, one piece standing
 * in the middle and a bench to sit before it.
 */
const whiteCube: Archetype = {
    zone: 'gallery',
    label: 'White cube',
    weight: 2.5,
    build: (context) => {
        const { random, size } = context;
        dressWalls(
            context,
            random.pick(['galleryWhite', 'galleryWhite', 'galleryGrey', 'galleryLilac', 'galleryBlue', 'galleryOchre']),
        );
        addBacklitCeiling(context, rectOf(1.2, 1.2, size - 1.2, size - 1.2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
        // A white cube shows one school at a time: recent abstract work, dreams painted plainly, or old masters.
        const school = random.weighted({ abstract: 4, surreal: 3, classic: 3 });
        const recent = school !== 'classic';
        const subjects = { abstract: abstractSubjects, surreal: surrealSubjects, classic: classicSubjects }[school];
        const walls = sides.filter((side) => context.info.edges[side].shape.kind !== 'open');
        const wanted = random.integer(2, 5);
        let hung = 0;
        for (let attempt = 0; attempt < 24 && hung < wanted && walls.length; attempt++) {
            const width = recent ? random.range(1.4, 3.2) : random.range(0.8, 2.2);
            const subject = random.pick(subjects);
            const centre = random.range(1.5, 1.75);
            const frame = recent
                ? random.pick(modernFrames)
                : random.pick(['metalDark', 'galleryDarkOak', 'gold'] as const);
            const side = random.pick(walls);
            const along = random.range(1.8 + width / 2, size - 1.8 - width / 2);
            if (hangLabelled(context, side, along, { subject, width, frame, centre })) hung++;
        }
        addArtwork(context, random, random.chance(0.3) ? 'colossal' : 'large', { clearance: 1.4 });
        const frame = axisFrame(preferredAxis(context));
        const bench = frame.point(size / 2, size / 2 + random.pick([-3.5, 3.5]));
        if (context.placement.claim(rectAround(bench, 1.4)))
            addGalleryBench(context, { position: bench, turns: frame.axis === 'x' ? 0 : 1 }, 2.4);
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
        scatter(context, 2, [1.1, 0.4], (placement) => addGalleryBench(context, placement, 2.2), 0.8);
    },
};

/**
 * A cast court: a hall two storeys high where the old masters' work stands in white plaster, casts of
 * statues along its walls on plain plinths and in its middle a cast of a column or a colossal head, as a
 * museum once copied what it could not carry home.
 */
const castCourt: Archetype = {
    zone: 'gallery',
    label: 'Cast court',
    weight: 1.2,
    windingStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 11]));
        // The upper storey is a gallery on piers round two or three walls, looking down into the court.
        const upper = random.shuffle(gallerySides(context, 4.6, 0.4, 2.4)).slice(0, random.integer(2, 3));
        const balustrade = { style: 'balustrade', material: 'plasterCast' } as const;
        if (upper.length)
            addGallery(context, {
                sides: upper,
                height: 4.6,
                depth: 2.4,
                thickness: 0.4,
                floor: 'galleryGranite',
                fascia: 'plasterCast',
                underside: 'plasterCast',
                guard: balustrade,
                stair: { width: 1.4, ...stairOf(stairLookFor(context)), guard: balustrade },
                piers: { material: 'plasterCast', half: 0.3, spacing: 3.2 },
            });
        addBacklitCeiling(context, rectOf(2, 2, size - 2, size - 2), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1.1,
        });
        const middle: Vec2 = [size / 2, size / 2];
        const spot = context.placement.claim(rectAround(middle, 2.2))
            ? middle
            : claimFreeSpot(context, random, [1.1, 1.1], { clearance: 0.9 });
        if (spot && random.chance(0.5))
            addCastColumn(context, { position: spot, turns: 0 }, context.ceilingHeight - 1.2, random.range(0.45, 0.65));
        else if (spot)
            addColossalHead(
                context,
                { position: spot, turns: 0 },
                { height: random.range(2.8, 3.8), material: 'plasterCast', attitude: 'upright' },
            );
        alongSolidWalls(context, 2.6, [1, 1], (position, turns) => {
            if (context.mesh.triangleCount > 28_000) return;

            addStatue(
                context,
                { position, turns },
                {
                    pose: random.pick(['standing', 'standing', 'mourning', 'coveringEyes'] as const),
                    material: 'plasterCast',
                    plinth: 'plasterCast',
                    plinthStyle: 'plain',
                    plinthHeight: random.range(0.5, 1.1),
                    scale: random.range(1, 1.3),
                },
            );
        });
        scatter(context, 2, [1.1, 0.4], (placement) => addGalleryBench(context, placement, 2.2), 0.8);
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
