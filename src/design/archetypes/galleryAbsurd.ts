import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addFoam } from '../../construction/elements/fallingWater';
import { stud } from '../../construction/elements/fixings';
import { addPodium } from '../../construction/elements/podium';
import { addPuddle } from '../../construction/elements/puddles';
import { addPlainChair, addTinyDoor } from '../../construction/elements/surreal';
import {
    addEndlessKeyboard,
    addPea,
    addWalkingPicture,
    addWallEar,
    type Stride,
} from '../../construction/props/absurdProps';
import { addCanopy } from '../../construction/props/basilicaProps';
import { addGalleryBench, addGallerySpot, addStanchionRope, addWallLabel } from '../../construction/props/galleryProps';
import { addGrandPiano } from '../../construction/props/salonProps';
import { addBucket } from '../../construction/props/saunaProps';
import { drawPainting, drawPlinth, paintingFrameTrim } from '../../construction/props/sculptureProps';
import { addMopBucket, addWetFloorSign } from '../../construction/props/serviceProps';
import { addEmptyShoes, addUselessThing, uselessThings } from '../../construction/props/uselessThings';
import { buildInteriorWall, edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { pacedAlong } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { typedKeys } from '../../shared/objects';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { absurdSubjects, hangPaintings } from '../artworks';
import type { Archetype } from './archetype';
import { dressFloor, solidSpans, undisturbed } from './galleryKit';
import {
    type AxisFrame,
    axisFrame,
    axisFrameTowards,
    claimAcrossWays,
    claimFreeSpot,
    claimNearMiddle,
    footprintOf,
    forwardOf,
    isSolidAt,
    preferredAxis,
    turnsToward,
} from './recipes';

/**
 * The gallery's conceptual rooms. Each is one idea nobody stopped, shown with all the care a museum has: ropes, benches,
 * labels, good light. The joke is never winked at.
 */

/** The even light of a museum's laylight over the whole room. */
const evenLight = (context: ChunkContext, strength: number, frame: MaterialKey = 'galleryWhite', inset = 1.2): void =>
    addBacklitCeiling(
        context,
        rectOf(inset, inset, context.size - inset, context.size - inset),
        context.ceilingHeight,
        {
            glass: 'backlitLaylight',
            frame,
            strength,
        },
    );

const monument = { top: 2.5, steps: 5, rise: 0.17, tread: 0.32, canopy: 6.6 };

/**
 * The monument to a pea: broad steps on every side up to four winding columns, a gilt canopy hung with velvet, a rope, and
 * under all of it, on a cushion under glass, one pea.
 */
const peaMonument: Archetype = {
    zone: 'gallery',
    label: 'Monument to a pea',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.raiseCeiling(9.2);
        context.wallIn(random.pick(['galleryOxblood', 'galleryGreen', 'galleryBlue']));
        evenLight(context, 0.45, 'gold');
        const { top, steps, rise, tread, canopy } = monument;
        const half = top + (steps - 1) * tread + 0.03;
        const middle = claimNearMiddle(context, half);
        const at = middle ?? claimNearMiddle(context, 0.5) ?? [size / 2, size / 2];
        const placement: PropPlacement = { position: at, turns: 0 };
        let height = 0;
        if (middle) {
            height = addPodium(
                context,
                { kind: 'square', rect: rectAround(at, top), open: sides },
                { steps, rise, tread, material: random.pick(['marbleWhite', 'grandRoseMarble'] as const) },
            );
            addCanopy(context, placement, top - 0.5, canopy);
            const reach = 1.02;
            const open = random.integer(0, 3);
            const corners: Vec2[] = [
                [at[0] - reach, at[1] - reach],
                [at[0] + reach, at[1] - reach],
                [at[0] + reach, at[1] + reach],
                [at[0] - reach, at[1] + reach],
            ];
            corners.forEach((corner, index) => {
                if (index !== open) addStanchionRope(context, corner, corners[(index + 1) % 4]);
            });
        }
        addPea(context, placement);
        context.addDownlight([at[0], height + (middle ? canopy - 1.9 : 5), at[1]], 0.75, height + 1, {
            color: 0xfff0d0,
            candela: 70,
            behavior: steadyLight,
        });
        for (const [x, z] of [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
        ]) {
            const bench: PropPlacement = {
                position: [size / 2 + x * 6.6, size / 2 + z * 6.6],
                turns: turnsToward([-x, -z]),
            };
            if (context.placement.claim(footprintOf(bench, [2.4, 0.8]))) addGalleryBench(context, bench, 2.4);
        }
    }),
};

/** What somebody left standing in the queue wore on their feet. */
const queued = [
    { material: 'bootLeather', boots: true },
    { material: 'grandLeatherBlack', boots: false },
    { material: 'grandLeather', boots: false },
    { material: 'lacquerRed', boots: false },
    { material: 'linen', boots: false },
    { material: 'grandLeatherBlack', boots: true },
    { material: 'tealVelvet', boots: false },
    { material: 'rubber', boots: true },
] as const;

/** Where along a wall of the room a door for nobody could be set, its floor free before it. */
const doorSpot = (context: ChunkContext): { side: Side; along: number } | undefined =>
    context.random
        .shuffle(sides.flatMap((side) => [8, 6.5, 9.5, 5, 11].map((along) => ({ side, along }))))
        .find(({ side, along }) => {
            const [x, , z] = wallFacePoint(side, along, 0, 0.8);
            return (
                isSolidAt(context, side, along, 0.7) &&
                context.placement.isFree(rectAround([x, z], 0.6), { ignoreCorners: true })
            );
        });

/** The rows of rope of a queue, how far it runs across the room, and how far apart people stand in it. */
const queue = { rows: 6, pitch: 1.55, first: 3.2, from: 2.7, to: 13.3, gap: 1.35, apart: 0.86 };

/**
 * The queue: ropes laid back and forth across the whole room, and in them, one behind another, twenty pairs of empty shoes.
 * At the head of it is a door that comes up to the knee, with a light on behind it.
 */
const longQueue: Archetype = {
    zone: 'gallery',
    label: 'The queue',
    weight: 1.3,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, size } = context;
        evenLight(context, 0.8);
        const spot = doorSpot(context);
        if (spot) {
            addTinyDoor(context, spot.side, spot.along, 0.42, 0.62);
            addWallLabel(context, spot.side, spot.along + 0.6);
        }
        const frame = axisFrameTowards(spot?.side ?? axisFrame(preferredAxis(context)).endSide);
        const { rows, pitch, first, from, to, gap, apart } = queue;
        const roped = Array.from({ length: rows }, (_, row) => {
            const along = first + row * pitch;
            const span: Vec2 = row % 2 ? [from + gap, to] : [from, to - gap];
            const isFree = context.placement.claim(frame.rect([along - 0.2, along + 0.2], span));
            if (isFree) addStanchionRope(context, frame.point(along, span[0]), frame.point(along, span[1]));
            return isFree;
        });
        // The line somebody at the back would walk, from the door to the end of the last rope.
        const door = spot?.along ?? size / 2;
        const last = first + (rows - 1) * pitch;
        const turnsAt = (row: number) => (row % 2 ? from + gap / 2 : to - gap / 2);
        const walk: Vec2[] = [
            [size - 1.05, door],
            [last + pitch * 0.55, door],
            [last + pitch * 0.55, turnsAt(rows - 1)],
        ];
        for (let row = rows - 1; row > 0; row--) {
            const lane = first + (row - 0.5) * pitch;
            walk.push([lane, turnsAt(row)], [lane, turnsAt(row - 1)]);
        }
        const people = pacedAlong(walk, apart).slice(0, 24);
        const missing = random.integer(6, 14);
        const small = random.integer(3, 18);
        people.forEach((stood, place) => {
            if (place === missing || !roped.some(Boolean)) return;

            const ahead: Vec2 = place ? people[place - 1] : [size, stood[1]];
            const [here, next] = [frame.point(...stood), frame.point(...ahead)];
            const yaw = Math.atan2(next[0] - here[0], next[1] - here[1]) + random.range(-0.18, 0.18);
            if (!context.isUnoccupied(rectAround(here, 0.2))) return;

            addEmptyShoes(
                context,
                { position: here, turns: 0, pose: { yaw } },
                { ...random.pick(queued), scale: place === small ? 0.62 : random.range(0.95, 1.08) },
            );
        });
    }),
};

/** One lip of water coming over the foot of a frame, from `x0` to `x1`, and down to the floor. */
const pourOver = ({ mesh }: ChunkContext, [x0, x1]: Vec2, bottom: number, trim: number): void => {
    const path: Vec2[] = [
        [bottom + 0.5, 0.045],
        [bottom + 0.03, 0.075],
        [bottom - trim * 0.4, 0.1],
        [bottom - trim - 0.1, 0.15],
        [bottom * 0.5, 0.23],
        [0.015, 0.29],
    ];
    const spread = (step: number) => 1 + step * 0.05;
    const middle = (x0 + x1) / 2;
    const fall = bottom + 0.5;
    for (let step = 0; step < path.length - 1; step++) {
        const [[y0, z0], [y1, z1]] = [path[step], path[step + 1]];
        const across = (x: number, at: number) => middle + (x - middle) * spread(at);
        mesh.quad(
            'bathFall',
            [
                [across(x0, step + 1), y1, z1],
                [across(x1, step + 1), y1, z1],
                [across(x1, step), y0, z0],
                [across(x0, step), y0, z0],
            ],
            [0, (z1 - z0) / Math.hypot(y1 - y0, z1 - z0), (y0 - y1) / Math.hypot(y1 - y0, z1 - z0)],
            [
                [0, y1 / fall],
                [1, y1 / fall],
                [1, y0 / fall],
                [0, y0 / fall],
            ],
        );
    }
};

/** A boat folded out of a page of the catalogue, afloat on a floor. */
const addPaperBoat = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [bow, stern]: [Vec3, Vec3] = [
            [0.2, 0.11, 0],
            [-0.2, 0.11, 0],
        ];
        for (const side of [-1, 1]) {
            const [keel0, keel1]: [Vec3, Vec3] = [
                [0.1, 0, side * 0.03],
                [-0.1, 0, side * 0.03],
            ];
            const wale: Vec3 = [0, 0.075, side * 0.085];
            for (const facing of [side, -side]) {
                mesh.triangle('parchment', [bow, keel0, wale], [0.2, 0, facing]);
                mesh.triangle('parchment', [keel0, keel1, wale], [0, -0.1, facing]);
                mesh.triangle('parchment', [stern, keel1, wale], [-0.2, 0, facing]);
                mesh.triangle(
                    'parchment',
                    [
                        [0.1, 0.04, side * 0.012],
                        [-0.1, 0.04, side * 0.012],
                        [0, 0.19, 0],
                    ],
                    [0, 0.1, facing],
                );
            }
        }
    });

/** The longest bare stretch of any edge wall, at least `length` metres of it. */
const longestWall = (context: ChunkContext, length: number): { side: Side; span: Vec2 } | undefined =>
    sides
        .flatMap((side) => solidSpans(context, side, 0.5).map((span) => ({ side, span })))
        .filter(({ span }) => span[1] - span[0] >= length)
        .sort((a, b) => b.span[1] - b.span[0] - (a.span[1] - a.span[0]))[0];

/** The storm, the frame it is in, and what it has done to the floor, drawn before a wall at the frame's back. */
const drawLeak = (context: ChunkContext, width: number): void => {
    const { mesh, random } = context;
    const [bottom, trim] = [1.15, paintingFrameTrim('gold', width)];
    drawPainting(mesh, 'seaStorm', width, bottom, 'gold');
    const half = width / 2;
    pourOver(context, [-half + 0.1, -half + 1.5], bottom, trim);
    pourOver(context, [-0.35, 0.6], bottom, trim);
    pourOver(context, [half - 0.75, half - 0.12], bottom, trim);
    for (const [x, reach] of [
        [-half + 0.8, 0.95],
        [0.12, 0.7],
        [half - 0.43, 0.5],
    ])
        addFoam(context, [x, 0.4], [reach, 0.3], 0.02, 'bathFall');
    addPuddle(context, [0, 1.15], [half + 0.5, 1.15], { height: 0.008 });
    addPuddle(context, [-0.9, 2.35], [1.5, 0.95], { height: 0.01 });
    addPaperBoat(context, { position: [0.75, 1.55], turns: 0, elevation: 0.01, pose: { yaw: 0.5, roll: 0.05 } });
    addBucket(context, { position: [0.12, 0.38], turns: 0 });
    addBucket(context, { position: [half - 0.42, 0.42], turns: 1 });
    addMopBucket(context, { position: [-half - 0.3, 2.1], turns: 1 });
    addWetFloorSign(context, { position: [half - 0.2, 2.5], turns: 0, pose: { yaw: random.range(-0.4, 0.4) } });
    context.addEmitter('spout', [0, 0.4, 0.5]);
    context.addSight([0, 0.1], half, 'wondrous', { kind: 'painting', subject: 'seaStorm' });
};

/**
 * The sea, leaking: a storm in a gilt frame as wide as a wall, coming in over the foot of the frame and down on to the
 * boards, with buckets under the worst of it, a sign out, and a paper boat.
 */
const leakingSea: Archetype = {
    zone: 'gallery',
    label: 'The sea, leaking',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.wallIn(random.pick(['galleryBlue', 'galleryGreen', 'galleryGrey', 'galleryCharcoal']));
        evenLight(context, 0.6);
        const width = 4.2;
        const reach = width / 2 + 0.65;
        const wall = longestWall(context, reach * 2);
        const hang = (placement: PropPlacement) =>
            context.withFrame({ ...placement, decay: 'whole' }, () => drawLeak(context, width));
        const claims = (placement: PropPlacement): boolean => {
            const rect = footprintOf(placement, [reach * 2, 0]);
            const [fx, fz] = forwardOf(placement.turns);
            const floor = {
                x0: rect.x0 + Math.min(0, fx * 2.9),
                z0: rect.z0 + Math.min(0, fz * 2.9),
                x1: rect.x1 + Math.max(0, fx * 2.9),
                z1: rect.z1 + Math.max(0, fz * 2.9),
            };
            return context.placement.claim(floor, { borderMargin: 0, ignoreCorners: true });
        };
        if (wall) {
            const middle = Math.min(Math.max(size / 2, wall.span[0] + reach), wall.span[1] - reach);
            const [x, , z] = wallFacePoint(wall.side, middle, 0, 0.004);
            const [nx, , nz] = wallFaceNormal(wall.side);
            const placement: PropPlacement = { position: [x, z], turns: turnsToward([nx, nz]) };
            if (claims(placement) && context.mountOnWall(wall.side, [middle - reach, middle + reach], [0, 4.8])) {
                hang(placement);
                return;
            }
        }
        // No wall is wide enough, so one is put up for it, as a gallery would.
        const frame = axisFrame(preferredAxis(context));
        const placement: PropPlacement = {
            position: frame.point(size / 2 - 0.9, size / 2),
            turns: frame.facingAlong(1),
        };
        if (!claims(placement)) return;

        const at = size / 2 - 1.06;
        buildInteriorWall(context, frame.point(at, size / 2 - reach), frame.point(at, size / 2 + reach), {
            thickness: 0.3,
            height: 5,
        });
        hang(placement);
    }),
};

/**
 * The room of useless things: twelve white plinths in ranks, a spot over each, and on them things for the house made with
 * great care so that none can be used.
 */
const uselessRoom: Archetype = {
    zone: 'gallery',
    label: 'Room of useless things',
    weight: 1.6,
    build: undisturbed((context) => {
        const { random, mesh, size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        context.wallIn(random.pick(['galleryWhite', 'galleryGrey', 'galleryLilac', 'galleryOchre']));
        evenLight(context, 0.8, 'galleryWhite', 4.4);
        const things = random.shuffle([...uselessThings]);
        let shown = 0;
        for (const along of [3.3, 6.4, 9.6, 12.7])
            for (const across of [4, size / 2, size - 4]) {
                const position = frame.point(along, across);
                if (!context.placement.claim(rectAround(position, 0.4), { ignoreCorners: true })) continue;

                const turns = frame.facingAlong(along < size / 2 ? -1 : 1);
                context.withFrame({ position, turns, decay: 'whole' }, () => {
                    const top = drawPlinth(mesh, 'galleryWhite', 0.32, 1, 'plain');
                    addUselessThing(context, { position: [0, 0], turns: 0, elevation: top }, things[shown], 1.15);
                    context.addBoxCollider(rectAround([0, 0], 0.33));
                    context.addSight([0, 0], 0.35, 'wondrous');
                });
                addGallerySpot(context, position, ceilingHeight, 5);
                shown++;
            }
        hangPaintings(context, random, { count: 3, subjects: absurdSubjects, frame: 'galleryOak', width: [1, 1.5] });
    }),
};

/** A spiral of keys, how far round it stands from its middle and how often it goes round. */
const spiral = { radius: 2.9, turns: 2.6, ceiling: 10 };

/**
 * The piano that went on: a grand piano whose keyboard does not stop where it should, but climbs out of its right-hand end and
 * round the room in a spiral, each key a little broader than the last, until it goes through the roof.
 */
const endlessPiano: Archetype = {
    zone: 'gallery',
    label: 'The piano that went on',
    weight: 1.2,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.raiseCeiling(spiral.ceiling);
        context.wallIn(random.pick(['galleryWhite', 'galleryOchre', 'galleryBlue', 'gallerySalonRed']));
        evenLight(context, 0.8);
        const { radius, turns } = spiral;
        const wood = random.pick(['ebony', 'mahogany'] as const);
        // The piano stands off the middle, so that the spiral it runs into has the middle to itself.
        const facing = random
            .shuffle([...sides])
            .map(axisFrameTowards)
            .find((frame) =>
                claimAcrossWays(context, frame.rect([3.5, 12.4], [size / 2 - radius - 0.35, size / 2 + radius + 0.35])),
            );
        if (!facing) {
            const spot = claimFreeSpot(context, random, [1.6, 2.2], { clearance: 0.6 });
            if (spot) addGrandPiano(context, { position: spot, turns: 0, decay: 'whole' }, wood);
            return;
        }
        const offset = 0.75;
        const heading = facing.facingAlong(1);
        const [ax, az] = facing.point(5.75, size / 2);
        const [fx, fz] = forwardOf(heading);
        const position: Vec2 = [ax - fz * offset, az + fx * offset];
        addGrandPiano(context, { position, turns: heading, decay: 'whole' }, wood);
        context.withFrame({ position, turns: heading, decay: 'whole' }, () =>
            addEndlessKeyboard(
                context,
                { position: [offset, 0.2 + radius], turns: 0 },
                { radius, heights: [0.92, spiral.ceiling + 0.4], turns, angle: -Math.PI / 2, wood },
            ),
        );
        context.addSight(facing.point(8, size / 2), radius, 'wondrous');
    }),
};

/** How far apart the ears stand, how high the rows are, and how tall one is. */
const ears = { pitch: 1.6, rows: [1.05, 2.45, 3.85, 5.1], height: 0.5, great: 2.9 };

/**
 * The room that listens: plaster ears in rows on every wall, floor to ceiling, one of them taller than a person, and in the middle of the floor a chair for whoever has something to say.
 */
const listeningRoom: Archetype = {
    zone: 'gallery',
    label: 'The room that listens',
    weight: 1.2,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.wallIn(random.pick(['galleryOxblood', 'galleryGreen', 'galleryCharcoal', 'galleryLilac']));
        dressFloor(context, random.pick(['feltGreen', 'feltRed', 'fabricDark'] as const));
        const great = longestWall(context, 5);
        if (great) {
            const along = middleOfSpan(great.span);
            context.mountOnWall(great.side, [along - 1.4, along + 1.4], [0.6, 4.6]);
            addWallEar(context, great.side, [along, 2.6], { height: ears.great, material: 'plasterCast' });
        }
        for (const side of sides) {
            const over = edgeOpeningTop(context, side) + 0.45;
            for (let along = ears.pitch / 2; along < size; along += ears.pitch)
                for (const up of ears.rows) {
                    if (!isSolidAt(context, side, along, 0.35) && up < over) continue;

                    const [half, tall] = [ears.height * 0.35, ears.height * 0.55];
                    if (context.mountOnWall(side, [along - half, along + half], [up - tall, up + tall]))
                        addWallEar(context, side, [along, up], {
                            height: ears.height,
                            material: 'plasterCast',
                            askew: random.range(-0.05, 0.05),
                        });
                }
        }
        // Lamps close under the ceiling rake down the walls, so that every ear throws the shadow of itself.
        for (const side of sides)
            for (const along of [3, 8, 13]) {
                const [x, , z] = wallFacePoint(side, along, 0, 1.3);
                context.addLight([x, context.ceilingHeight - 0.4, z], {
                    color: 0xffeedd,
                    candela: 13,
                    behavior: steadyLight,
                });
            }
        const middle = claimNearMiddle(context, 0.7);
        if (!middle) return;

        const turns = random.pick([0, 1, 2, 3] as const);
        context.mesh.disc('plasterCast', middle, [0, 1.3], 0.012);
        addPlainChair(context, { position: middle, turns, decay: 'whole' }, 'galleryOak');
        context.addBoxCollider(rectAround(middle, 0.24));
        context.addDownlight([middle[0], context.ceilingHeight - 0.05, middle[1]], 1.25, 0, {
            color: 0xfff0d8,
            candela: 95,
            behavior: steadyLight,
        });
    }),
};

/** Walls long faded, each with the colour it still has where a picture kept the light off it. */
const fadedWalls = {
    galleryOxblood: 'galleryOxbloodKept',
    galleryGreen: 'galleryGreenKept',
    galleryBlue: 'galleryBlueKept',
    galleryCharcoal: 'galleryCharcoalKept',
} as const satisfies Partial<Record<MaterialKey, MaterialKey>>;

/** Patches of the old colour on a wall where pictures hung for years, each with its nail and its label still up. */
const leaveGhosts = (context: ChunkContext, side: Side, kept: MaterialKey): void => {
    const { mesh, random } = context;
    for (const [from, to] of solidSpans(context, side, 0.6))
        for (let along = from + 1; along < to - 0.8; along += 2.3) {
            const [half, tall] = [random.range(0.42, 0.7), random.range(0.5, 0.75)];
            const middle = 1.75;
            if (!context.mountOnWall(side, [along - half, along + half], [middle - tall, middle + tall])) continue;

            const point = (x: number, y: number) => wallFacePoint(side, along + x, middle + y, 0.006);
            mesh.quad(
                kept,
                [point(-half, -tall), point(half, -tall), point(half, tall), point(-half, tall)],
                wallFaceNormal(side),
            );
            stud(mesh, 'brass', wallFacePoint(side, along, middle + tall * 0.7, 0.02), 0.025);
            addWallLabel(context, side, along + half + 0.3);
        }
};

/** Turns a walking picture so that it makes its way along `frame`. */
const walkingAlong = (frame: AxisFrame): PropPlacement['turns'] => {
    const [from, to] = [frame.point(0, 0), frame.point(1, 0)];
    return turnsToward([from[1] - to[1], to[0] - from[0]]);
};

/**
 * The pictures leave: patches of old colour on the walls where they hung, and down the middle of the room the pictures themselves, in
 * their gilt frames, walking out in single file on bare legs.
 */
const picturesLeave: Archetype = {
    zone: 'gallery',
    label: 'The pictures leave',
    weight: 1.4,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        const wall = random.pick(typedKeys(fadedWalls));
        context.wallIn(wall);
        evenLight(context, 0.75);
        const ways = sides.filter(
            (side) => context.edgeKind(side) !== 'wall' && Math.abs(context.info.edges[side].level) < 0.05,
        );
        const frame = axisFrameTowards(ways.length ? random.pick(ways) : axisFrame(preferredAxis(context)).endSide);
        for (const side of [...frame.acrossSides, frame.startSide]) leaveGhosts(context, side, fadedWalls[wall]);
        const flesh = random.pick(['plasterCast', 'marbleStatuary', 'bronze'] as const);
        const subjects = random.shuffle([
            ...absurdSubjects,
            'portrait',
            'horse',
            'vanitas',
            'courtGroup',
            'hiddenFace',
        ] as const);
        const strideOf: readonly Stride[] = ['striding', 'passing', 'stepping'];
        const turns = walkingAlong(frame);
        const bend = random.pick([-1, 1]) * random.range(0.7, 1.1);
        const across = (along: number) => size / 2 + Math.sin(((along - 2) / 12) * Math.PI * 1.4) * bend;
        for (const [place, subject] of subjects.slice(0, 6).entries()) {
            const along = 2.4 + place * 2.15;
            const position = frame.point(along, across(along));
            const width = Math.min(1.25, 1.02 * paintingAspect[subject]);
            const floor = footprintOf({ position, turns }, [width + 0.25, 0.7]);
            if (
                !context.placement.claim(floor, { ignoreWays: true, ignoreDoorways: true }) ||
                !context.isUnoccupied(floor)
            )
                continue;

            addWalkingPicture(
                context,
                { position, turns, pose: { yaw: random.range(-0.07, 0.07) } },
                {
                    subject,
                    width,
                    frame: random.pick(['gold', 'gold', 'galleryDarkOak'] as const),
                    stride: strideOf[place % 3],
                    flesh,
                    lean: random.range(0.02, 0.07),
                },
            );
        }
    }),
};

export const galleryAbsurdArchetypes = {
    peaMonument,
    longQueue,
    leakingSea,
    uselessRoom,
    endlessPiano,
    listeningRoom,
    picturesLeave,
} satisfies Record<string, Archetype>;
