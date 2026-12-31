import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { drawProjected } from '../../construction/elements/patterning';
import { addFigure } from '../../construction/props/figures';
import { addGalleryBench } from '../../construction/props/galleryProps';
import { addArmchair } from '../../construction/props/grandProps';
import { addFloorLamp } from '../../construction/props/homeProps';
import {
    addGullet,
    addLanternTide,
    addPiercedLantern,
    addRestlessEye,
    addSpottedSwelling,
    addSwelling,
    drawEndlessLine,
    type LoopSheet,
    type Swelling,
} from '../../construction/props/patternPieces';
import { drawPlinth } from '../../construction/props/sculptureProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf } from '../../shared/rect';
import { minus, plus } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { benchBeforeWall, lightFromNowhere, longestWall, undisturbed, wallPieces } from './galleryKit';
import { axisFrame, axisFrameTowards, claimFreeSpot, preferredAxis, turnsToward } from './recipes';

/**
 * The gallery's rooms of one thing repeated until it is a place: a pattern thrown over everything, spots, ribs, lanterns, a
 * line. Whoever made each of them began in a corner and saw no reason to leave off.
 */

/** Black all round, on a floor of black glass, for a room that brings its own light. */
const blackOut = (context: ChunkContext): void =>
    context.finishIn({
        floor: 'galleryBlackGlass',
        wallLower: 'galleryBlack',
        wallUpper: 'galleryBlack',
        ceiling: 'galleryBlack',
    });

/** Covers the bare walls of the room in `material`, a hair off them, up to `top`, its picture coming round every 5 m. */
const paperWalls = (context: ChunkContext, material: MaterialKey, top: number): void => {
    const repeat = 5;
    for (const side of sides)
        for (const { span, heights } of wallPieces(context, side, top)) {
            const at = (along: number, height: number) => wallFacePoint(side, along, height, 0.004);
            context.mesh.quad(
                material,
                [at(span[0], heights[0]), at(span[1], heights[0]), at(span[1], heights[1]), at(span[0], heights[1])],
                wallFaceNormal(side),
                [
                    [span[0] / repeat, heights[0] / repeat],
                    [span[1] / repeat, heights[0] / repeat],
                    [span[1] / repeat, heights[1] / repeat],
                    [span[0] / repeat, heights[1] / repeat],
                ],
            );
        }
};

const slides = ['thrownSpotsBlue', 'thrownSpotsPink', 'thrownBandsBlack', 'thrownBandsFire', 'thrownNet'] as const;

/** What stands about in the thrown picture: how far down the room, how far to one side of it, and how it is turned. */
const setInPicture = [
    { thing: 'chair', off: 5.2, beside: -1.7, yaw: 2.6 },
    { thing: 'lamp', off: 5.9, beside: -2.6, yaw: 0 },
    { thing: 'statue', off: 6.6, beside: 1.6, yaw: 3.3 },
    { thing: 'chair', off: 8.4, beside: -0.3, yaw: 3.6 },
    { thing: 'bench', off: 9.6, beside: 2.7, yaw: 0.5 },
    { thing: 'plinth', off: 9.4, beside: -3.1, yaw: 0.3 },
] as const;

/**
 * The room that is flat from here: one picture is thrown over a furnished room, walls, floor, ceiling, armchairs, statue and
 * all. From a white spot on the floor it is a flat sheet with nothing in it. One step to the side, and it has furniture.
 */
const flatFromHere: Archetype = {
    zone: 'gallery',
    label: 'The room that is flat from here',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh, size, ceilingHeight } = context;
        blackOut(context);
        const axis = axisFrame(preferredAxis(context));
        const frame = axisFrameTowards(random.pick([axis.startSide, axis.endSide]));
        const from = 1.9;
        const [x, z] = frame.point(from, size / 2);
        const [ax, az] = frame.point(from + 1, size / 2);
        const projector = {
            lens: [x, worldConfig.eyeHeight, z] as Vec3,
            along: [ax - x, 0, az - z] as Vec3,
            repeat: random.range(1, 1.3),
        };
        const furnish = (thing: (typeof setInPicture)[number]['thing']): void => {
            const here: PropPlacement = { position: [0, 0], turns: 0 };
            if (thing === 'chair') addArmchair(context, here, 'linen');
            else if (thing === 'bench') addGalleryBench(context, here, 1.9);
            else if (thing === 'lamp') addFloorLamp(context, here, false);
            else {
                const top = drawPlinth(mesh, 'galleryWhite', 0.34, thing === 'plinth' ? 1.15 : 0.5, 'plain');
                context.addBoxCollider(rectAround([0, 0], 0.36));
                if (thing === 'plinth') mesh.sphere('galleryWhite', [0, top + 0.3, 0], 0.3, 24);
                else
                    addFigure(
                        context,
                        { position: [0, 0], turns: 0, elevation: top, decay: 'whole' },
                        {
                            pose: random.pick(['armsOpen', 'dancingUp', 'reaching'] as const),
                            material: 'galleryWhite',
                            build: 'average',
                            outfit: {},
                        },
                    );
            }
        };
        drawProjected(mesh, random.pick(slides), 'galleryBlack', projector, () => {
            paperWalls(context, 'galleryWhite', ceilingHeight - 0.02);
            mesh.level('galleryWhite', rectOf(0.12, 0.12, size - 0.12, size - 0.12), 0.012);
            mesh.level('galleryWhite', rectOf(0.12, 0.12, size - 0.12, size - 0.12), ceilingHeight - 0.02, 'down');
            for (const { thing, off, beside, yaw } of setInPicture) {
                const position = frame.point(from + off, size / 2 + beside);
                const reach = thing === 'bench' ? 0.95 : 0.45;
                if (!context.placement.claim(rectAround(position, reach), { ignoreWays: true })) continue;

                context.withFrame({ position, turns: frame.facingAlong(1), decay: 'whole', pose: { yaw } }, () =>
                    context.withoutSeats(() => furnish(thing)),
                );
            }
        });
        mesh.disc('globe', [x, z], [0, 0.3], 0.02);
        lightFromNowhere(context, 3);
    }),
};

/**
 * The mercury garden: pools and stalks and drops of looking-glass risen out of a black floor, in a room papered with one
 * pattern to the ceiling and over it, and every one of them full of the pattern, bent as it is bent.
 */
const mercuryGarden: Archetype = {
    zone: 'gallery',
    label: 'The mercury garden',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, mesh, size, ceilingHeight } = context;
        blackOut(context);
        const paper = random.pick(['thrownBandsBlack', 'thrownBandsFire', 'thrownNet'] as const);
        paperWalls(context, paper, ceilingHeight - 0.02);
        const [low, high] = [0.12, size - 0.12];
        mesh.quad(
            paper,
            [
                [low, ceilingHeight - 0.02, low],
                [high, ceilingHeight - 0.02, low],
                [high, ceilingHeight - 0.02, high],
                [low, ceilingHeight - 0.02, high],
            ],
            [0, -1, 0],
            [
                [0, 0],
                [3, 0],
                [3, 3],
                [0, 3],
            ],
        );
        const kinds = ['pillar', 'drop', 'wave', 'twin', 'drop', 'wave', 'twin', 'drop'] as const satisfies Swelling[];
        for (const kind of kinds) {
            const scale = kind === 'pillar' ? ceilingHeight / 6 : random.range(0.75, 1.5);
            const at = claimFreeSpot(context, random, [0.75 * scale, 0.75 * scale], { clearance: 0.55, margin: 0.9 });
            if (!at) continue;

            const placement = { position: at, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } } as const;
            addSwelling(context, placement, kind, 'mirrorSilver', scale);
        }
        // What has come off them, and not come down.
        for (let drop = 0; drop < 16; drop++) {
            const radius = random.range(0.05, 0.3);
            const at: Vec3 = [
                random.range(1.5, size - 1.5),
                random.range(2.5, ceilingHeight - 0.6),
                random.range(1.5, size - 1.5),
            ];
            mesh.withoutRefinement(() =>
                mesh.ellipsoid(
                    'mirrorSilver',
                    at,
                    [radius, radius * random.range(0.8, 1.25), radius],
                    [0, 1, 0],
                    0,
                    18,
                ),
            );
        }
        lightFromNowhere(context, 9);
    }),
};

/** The colours a long thing runs through, one end to the other. */
const runs = [
    ['neonViolet', 'neonPink', 'neonRed', 'neonAmber', 'neonPink', 'neonViolet'],
    ['neonCyan', 'ledBar', 'neonViolet', 'neonPink', 'neonRed', 'neonAmber'],
    ['neonGreen', 'neonCyan', 'ledBar', 'neonViolet', 'neonPink', 'neonRed'],
] as const satisfies readonly (readonly MaterialKey[])[];

/** The gullet: ribs of light down the length of a black hall, no two the same shape, that open and close and lean as they go. */
const lightGullet: Archetype = {
    zone: 'gallery',
    label: 'The gullet',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        blackOut(context);
        const frame = axisFrame(preferredAxis(context));
        const [from, to] = [1.7, size - 1.7];
        context.placement.reserve(frame.rect([from - 0.4, to + 0.4], [size / 2 - 3, size / 2 + 3]));
        context.withFrame({ position: frame.point(from, size / 2), turns: frame.facingAlong(1), decay: 'whole' }, () =>
            addGullet(context, to - from, random.pick(runs)),
        );
    }),
};

/**
 * The tide that stopped: some hundreds of small lanterns, hung from the ceiling of a black hall to the shape of a sea, over a
 * floor of black glass, between walls of looking-glass, so that there is no telling where it leaves off.
 */
const lanternTide: Archetype = {
    zone: 'gallery',
    label: 'The tide that stopped',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, ceilingHeight } = context;
        blackOut(context);
        paperWalls(context, 'mirrorSilver', ceilingHeight - 0.1);
        addLanternTide(context, { pitch: 0.92, low: 2.35, high: 5.3, colours: random.pick(runs) });
    }),
};

/** The rings behind a restless eye, from its pupil out. */
const eyeRings = [
    ['holoAmber', 'fairSignRed', 'holoMagenta', 'rackBlue', 'holoCyan'],
    ['rackWhite', 'holoCyan', 'rackBlue', 'crystalViolet', 'holoMagenta'],
    ['holoMagenta', 'holoAmber', 'paperLamp', 'rackGreen', 'coolantGlow'],
] as const satisfies readonly (readonly MaterialKey[])[];

/**
 * The picture that will not keep still: an eye as high as the wall, lit from behind, with black spokes across it that bend and
 * a second set that bend the other way. Hardly anything in it moves. There is a bench, for as long as that can be borne.
 */
const restlessEye: Archetype = {
    zone: 'gallery',
    label: 'The picture that will not keep still',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, size, ceilingHeight } = context;
        blackOut(context);
        const wall = longestWall(context, 3);
        if (!wall) return;

        const { side, span } = wall;
        const radius = Math.min(2.65, (span[1] - span[0]) / 2 - 0.25);
        const along = Math.min(span[1] - radius - 0.2, Math.max(span[0] + radius + 0.2, size / 2));
        const height = Math.min(ceilingHeight - radius - 0.25, Math.max(radius + 0.3, 2.9));
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        const [nx, , nz] = wallFaceNormal(side);
        const rings = random.pick(eyeRings);
        context.mountOnWall(side, [along - radius, along + radius], [height - radius, height + radius]);
        context.withFrame({ position: [x, z], turns: turnsToward([nx, nz]), elevation: height, decay: 'whole' }, () =>
            addRestlessEye(context, radius, rings),
        );
        context.addLight([x + nx * 1.5, height, z + nz * 1.5], { color: 0xff9ad0, candela: 26, behavior: steadyLight });
        context.addLight([x + nx * 4, 1.6, z + nz * 4], { color: 0x9ab8ff, candela: 9, behavior: steadyLight });
        benchBeforeWall(context, side, along, 6, 2.4);
        context.addSight([x + nx * 2, z + nz * 2], radius, 'wondrous');
    }),
};

/**
 * The lantern with holes in it: a pierced lantern as tall as a child, hung in the middle of a black hall and going round, and
 * the floor and the ceiling going round with it, in lozenges that stretch the further they get.
 */
const piercedLantern: Archetype = {
    zone: 'gallery',
    label: 'The lantern with holes in it',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size, ceilingHeight } = context;
        context.finishIn({
            floor: 'galleryBlack',
            wallLower: 'galleryCharcoal',
            wallUpper: 'galleryCharcoal',
            ceiling: 'galleryBlack',
        });
        const middle: Vec2 = [size / 2, size / 2];
        const at: Vec3 = [middle[0], ceilingHeight * 0.55, middle[1]];
        const colours = random.pick([
            ['paperLamp', 'shopAmber', 'abyssGlowRed'],
            ['holoCyan', 'abyssGlow', 'crystalViolet'],
            ['paperLamp', 'holoMagenta', 'crystalViolet'],
        ] as const satisfies readonly (readonly MaterialKey[])[]);
        addPiercedLantern(context, at, colours, size / 2 - 0.35);
        context.addLustre(at, {
            figure: 'lace',
            arms: 14,
            turn: 0,
            reach: 13,
            color: 0xffd9a8,
            candela: 95,
            behavior: steadyLight,
        });
        context.addLight(at, { color: 0xffd9a8, candela: 14, behavior: steadyLight });
        context.addSight(middle, 2, 'wondrous');
    }),
};

/** The wall on `side` as a sheet for a line to run over, `count` cells long, but for its way out and whatever cell touches it. */
const sheetOn = (context: ChunkContext, side: Side, count: number): LoopSheet => {
    const { size, ceilingHeight } = context;
    const inset = worldConfig.wallHalfThickness;
    const cell = (size - inset * 2) / count;
    const rows = Math.round(ceilingHeight / cell);
    const rise = ceilingHeight / rows;
    const corner = wallFacePoint(side, inset, 0, 0);
    const along = minus(wallFacePoint(side, inset + cell, 0, 0), corner);
    const pieces = wallPieces(context, side, ceilingHeight, 0.05);
    const isWall = ([x, y, z]: Vec3): boolean => {
        const across = along[0] ? x : z;
        return pieces.some(
            ({ span, heights }) =>
                across >= span[0] - 0.12 &&
                across <= span[1] + 0.12 &&
                y >= heights[0] - 0.05 &&
                y <= heights[1] + 0.05,
        );
    };
    const corners = [-0.45, 0.45].flatMap((left) => [-0.45, 0.45].map((above): Vec2 => [left, above]));
    return {
        corner,
        along,
        up: [0, rise, 0],
        cells: [count, rows],
        normal: wallFaceNormal(side),
        skips: (centre) =>
            !corners.every(([left, above]) => isWall(plus(plus(centre, along, left), [0, rise, 0], above))),
    };
};

/**
 * The line that would not stop: loops and hairpins of light, two lines side by side, over the floor, up all four walls and
 * across the ceiling. Nobody has found an end of it.
 */
const endlessLine: Archetype = {
    zone: 'gallery',
    label: 'The line that would not stop',
    weight: 1.3,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, size, ceilingHeight } = context;
        context.finishIn({
            floor: 'galleryBlack',
            wallLower: 'galleryBlack',
            wallUpper: 'galleryBlack',
            ceiling: 'galleryBlack',
        });
        const material = random.pick(['holoMagenta', 'coolantGlow', 'amberGlowDim', 'rackWhite', 'holoAmber'] as const);
        const slot = { material, animation: { kind: 'pulse', periodSeconds: 11, minimum: 0.55 } } as const;
        const inset = worldConfig.wallHalfThickness;
        const count = 16;
        const cell = (size - inset * 2) / count;
        const wide = 0.12;
        for (const [height, up] of [
            [0, 1],
            [ceilingHeight, -1],
        ])
            drawEndlessLine(
                context,
                slot,
                {
                    corner: [inset, height, inset],
                    along: [cell, 0, 0],
                    up: [0, 0, cell],
                    cells: [count, count],
                    normal: [0, up, 0],
                },
                wide,
            );
        for (const side of sides) drawEndlessLine(context, slot, sheetOn(context, side, count), wide);
        for (const [x, z] of [
            [4, 4],
            [12, 4],
            [4, 12],
            [12, 12],
        ])
            context.addLight([x, 2.4, z], { color: 0xffe0f0, candela: 5, behavior: slot.animation });
    }),
};

/** What a colony glows in, all together. */
const colonyLights = [
    ['neonRed', 'fairSignRed', 'paperLamp'],
    ['holoCyan', 'neonGreen', 'rackWhite'],
    ['holoMagenta', 'neonAmber', 'neonViolet'],
] as const satisfies readonly (readonly MaterialKey[])[];

/**
 * The colony: swellings of wet black lacquer, some as high as the ceiling and grown into it, and all of them come out in spots
 * of light that wax and wane as slowly as breath. It is not certain that they are finished.
 */
const colony: Archetype = {
    zone: 'gallery',
    label: 'The colony',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, ceilingHeight } = context;
        blackOut(context);
        const colours = random.pick(colonyLights);
        const kinds = [
            'pillar',
            'pillar',
            'twin',
            'wave',
            'pillar',
            'drop',
            'twin',
            'wave',
            'drop',
        ] as const satisfies Swelling[];
        kinds.forEach((kind, index) => {
            const scale = kind === 'pillar' ? ceilingHeight / 6 : random.range(0.8, 1.6);
            const at = claimFreeSpot(context, random, [0.7 * scale, 0.7 * scale], { clearance: 0.55, margin: 0.8 });
            if (!at) return;

            addSpottedSwelling(
                context,
                { position: at, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
                kind,
                colours,
                scale,
            );
            if (index < 7)
                context.addLight([at[0] + 0.9, 1.5, at[1] + 0.9], {
                    color: 0xffb0a0,
                    candela: 5,
                    behavior: { kind: 'pulse', periodSeconds: 5.3 + index, minimum: 0.4 },
                });
        });
    }),
};

export const galleryPatternArchetypes = {
    flatFromHere,
    mercuryGarden,
    lightGullet,
    lanternTide,
    restlessEye,
    piercedLantern,
    endlessLine,
    colony,
} satisfies Record<string, Archetype>;
