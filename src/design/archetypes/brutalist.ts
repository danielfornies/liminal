import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, otherAxis } from '../../construction/edgeFrame';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addGallery } from '../../construction/elements/galleries';
import {
    addBalcony,
    type LevelStyle,
    type RaisedOpening,
    raisedOpenings,
    wallFrame,
} from '../../construction/elements/levels';
import { addBareBulb } from '../../construction/elements/lighting';
import {
    addEdgeGuard,
    addPathGuard,
    addPathWall,
    addSlab,
    orientedRect,
    polar,
} from '../../construction/elements/organic';
import { addPlatform, addSunkenFloor } from '../../construction/elements/platforms';
import { addSwitchback, addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addPlainChair, addToppledChair } from '../../construction/elements/surreal';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    buildFloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addCastBench, addCastBlock, addCastTable } from '../../construction/props/castProps';
import { addConferenceTable, addDesk } from '../../construction/props/officeProps';
import {
    addCableDrum,
    addCrateStack,
    addEmptyPlinth,
    addFallenBarrier,
    addFallenMonolith,
    addMattress,
    addPipeOffcuts,
    addRubble,
} from '../../construction/props/sculptureProps';
import { addBench, addPlant } from '../../construction/props/spaProps';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Axis, PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { addArtwork, pickPiece } from '../artworks';
import { placeSeat } from '../seating';
import { stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { brutalistHallArchetypes } from './brutalistHalls';
import { buildStairHall, climbTo, planGalleryClimb, raisedCeiling, raisedOpeningWithin } from './levels';
import {
    alongRoomWall,
    backWallOf,
    freeInRoom,
    halfMetres,
    lowerRoomCeiling,
    placeHall,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    anyWay,
    askew,
    axisFrame,
    claimAgainstRoomWall,
    claimFreeSpot,
    fixtureState,
    gridCenters,
    nudged,
    preferredAxis,
    quarterTurns,
    randomTurns,
    solidSides,
    turnedAround,
    turnsToSide,
} from './recipes';

/** Deep beams across the room with a strip of sky between each pair, light raking down between them. */
const beamsAndSlots = (context: ChunkContext, beamAxis: Axis, spacing = 4): void => {
    const { size } = context;
    addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [beamAxis], {
        spacing,
        width: 0.5,
        depth: 1.3,
        material: 'boardConcrete',
    });
    const frame = axisFrame(beamAxis);
    for (let across = spacing; across < size - 0.1; across += spacing) {
        if (context.random.chance(0.7))
            addSkylight(context, frame.rect([0.6, size - 0.6], [across - 0.7, across + 0.7]), {
                mullionSpacing: 3,
                shaftHeight: 2,
            });
    }
};

/**
 * Now and then, with odds `chance`, a monument in the hall: a heroic figure, a head or a hand too big for
 * any statue, a giant kneeling under the beams.
 */
const monument = (context: ChunkContext, chance: number): void => {
    const { random } = context;
    if (random.chance(chance))
        addArtwork(context, random, random.chance(0.45) ? 'colossal' : 'large', {
            clearance: 1.1,
            averted: random.chance(0.3),
        });
};

/**
 * What the people who used a hall left in it: heaps of fallen concrete, a lone chair upright or knocked
 * over, a mattress, a cable drum, crates, offcuts of pipe, a barrier thrown down, an empty plinth, a slab
 * of black stone laid on its face. `count` of them, each in a clear spot and turned any way.
 */
export const leftBehind = (context: ChunkContext, count: number, elevation?: number): void => {
    const { random } = context;
    for (let item = 0; item < count; item++) {
        const kind = random.weighted({
            rubble: 3,
            chair: 2,
            toppled: 1,
            mattress: 1,
            drum: 1.5,
            crates: 1.5,
            pipes: 1.5,
            barrier: 1,
            plinth: 1,
            slab: 0.6,
            block: 1.6,
            castBench: 1,
            castTable: 0.8,
        });
        const reach = {
            rubble: 1,
            chair: 0.4,
            toppled: 0.7,
            mattress: 1.3,
            drum: 0.8,
            crates: 0.7,
            pipes: 1.2,
            barrier: 1.2,
            plinth: 0.55,
            slab: 1.5,
            block: 0.4,
            castBench: 1.1,
            castTable: 1,
        }[kind];
        const spot = claimFreeSpot(context, random, [reach, reach], { clearance: 0.6, margin: 0.4 });
        if (!spot) continue;

        const placement = anyWay(random, spot, elevation);
        if (kind === 'rubble')
            addRubble(context, placement, random.range(0.45, 1), random.pick(['concrete', 'boardConcrete'] as const));
        else if (kind === 'chair')
            addPlainChair(context, { ...placement, pose: { yaw: random.range(-Math.PI, Math.PI) } });
        else if (kind === 'toppled') addToppledChair(context, placement);
        else if (kind === 'mattress') addMattress(context, placement);
        else if (kind === 'drum') addCableDrum(context, placement, random.range(0.35, 0.65));
        else if (kind === 'crates') addCrateStack(context, placement);
        else if (kind === 'pipes')
            addPipeOffcuts(context, placement, random.pick(['metalRust', 'metalDark', 'concrete'] as const));
        else if (kind === 'barrier') addFallenBarrier(context, placement);
        else if (kind === 'plinth')
            addEmptyPlinth(context, placement, {
                material: random.pick(['boardConcrete', 'polishedConcrete'] as const),
            });
        else if (kind === 'block') addCastBlock(context, placement);
        else if (kind === 'castBench') addCastBench(context, placement, random.range(1.4, 2.2));
        else if (kind === 'castTable')
            addCastTable(context, placement, [random.range(1.2, 1.8), random.range(0.6, 0.9)]);
        else addFallenMonolith(context, placement, random.range(1.4, 2.2));
    }
};

/** A bench of the hall: a cast one more often than the catalogue's, in any of its lengths. */
const hallBench = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.random.chance(0.45) ? addCastBench(context, placement, length) : addBench(context, placement, length);

/** A concrete planter with a plant in it, or gone to dirt, turned a little off the hall's grid: a box, a trough, a drum, a stepped pair. */
const planter = (context: ChunkContext, center: Vec2): void => {
    const { random } = context;
    const shape = random.weighted({ box: 3, trough: 1.5, drum: 1.5, stepped: 1 });
    const [half, height] = [random.range(0.45, 0.7), random.range(0.35, 0.75)];
    const reach = shape === 'trough' ? half * 1.7 : half;
    if (!context.placement.claim(rectAround(center, reach + 0.15))) return;

    const material = random.pick(['boardConcrete', 'boardConcrete', 'polishedConcrete', 'concrete'] as const);
    context.addSight(center, half);
    context.withFrame({ position: center, turns: 0, pose: askew(random, shape === 'trough' ? 0.05 : 0.12) }, () => {
        const { mesh } = context;
        if (shape === 'trough') {
            mesh.box(material, [-half * 1.7, 0, -half * 0.5], [half * 1.7, height * 0.8, half * 0.5]);
            context.addBoxCollider(rectAround([0, 0], half * 1.7, half * 0.5));
        } else if (shape === 'drum') {
            mesh.cylinder(material, [0, 0], half, [0, height], { segments: 14 });
            context.addCircleCollider([0, 0], half);
        } else {
            mesh.box(material, [-half, 0, -half], [half, height, half]);
            if (shape === 'stepped')
                mesh.box(material, [-half * 0.6, height, -half * 0.6], [half * 0.6, height + 0.18, half * 0.6]);
            context.addBoxCollider(rectAround([0, 0], half));
        }
        const rise = shape === 'stepped' ? height + 0.18 : shape === 'trough' ? height * 0.8 : height;
        if (random.chance(0.75))
            addPlant(context, { position: [0, 0], turns: 0, elevation: rise - 0.45 }, random.range(1.2, 1.9));
    });
};

const terraceAtrium: Archetype = {
    zone: 'brutalist',
    label: 'Terrace atrium',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const walls = solidSides(context);
        const side = walls.length ? random.pick(walls) : null;
        const height = 2.04;
        if (side) {
            const depth = random.range(3.6, 4.6);
            const span: Vec2 = [2.6, size - 2.6];
            const terrace = {
                n: { x0: span[0], z0: 0.12, x1: span[1], z1: depth },
                s: { x0: span[0], z0: size - depth, x1: span[1], z1: size - 0.12 },
                w: { x0: 0.12, z0: span[0], x1: depth, z1: span[1] },
                e: { x0: size - depth, z0: span[0], x1: size - 0.12, z1: span[1] },
            }[side] satisfies Rect;
            const stairsSide = { n: 's', s: 'n', w: 'e', e: 'w' } as const;
            addPlatform(context, terrace, {
                height,
                material: 'polishedConcrete',
                sideMaterial: 'boardConcrete',
                stairs: [{ side: stairsSide[side], width: 1.8, along: random.pick([5, size - 5]) }],
                railing: { material: 'metalDark', postSpacing: 2 },
            });
        } else {
            const middle = size / 2;
            const frame = axisFrame(preferredAxis(context));
            const terrace = frame.rect([middle - 2.4, middle + 2.4], [middle - 1.6, middle + 1.6]);
            addPlatform(context, terrace, {
                height,
                material: 'polishedConcrete',
                sideMaterial: 'boardConcrete',
                stairs: [{ side: frame.startSide }, { side: frame.endSide }],
                railing: { material: 'metalDark', postSpacing: 2 },
            });
        }
        beamsAndSlots(context, random.chance(0.5) ? 'x' : 'z');
        monument(context, 0.3);
        for (let attempt = 0; attempt < 5; attempt++)
            if (random.chance(0.5)) planter(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        // Benches facing the monument or a planter, or set back against a wall looking out over the hall.
        const benches = random.integer(1, 4);
        for (let bench = 0; bench < benches; bench++) {
            const placement = placeSeat(context, random, [2, 0.5], 0.8);
            if (placement) hallBench(context, nudged(random, placement, 0.12), random.pick([1.4, 1.6, 2, 2.4, 2.8]));
        }
        leftBehind(context, random.integer(1, 3));
    },
};

const sunkenForum: Archetype = {
    zone: 'brutalist',
    label: 'Sunken forum',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const middle = size / 2;
        const half = random.range(3.4, 4.2);
        const depth = random.pick([1.02, 1.36]);
        const pit = rectAround([middle, middle], half);
        addSunkenFloor(context, pit, {
            depth,
            floor: 'polishedConcrete',
            wall: 'boardConcrete',
            stairs: ['n', 's', 'e', 'w'],
        });
        const frame = axisFrame(preferredAxis(context));
        for (const sign of [-1, 1] as const) {
            const across = middle + sign * (half - 0.45);
            for (const along of [middle - 2.4, middle + 2.4]) {
                // Some benches are gone, the rest shoved about by whoever last sat.
                if (random.chance(0.15)) continue;
                hallBench(
                    context,
                    nudged(
                        random,
                        {
                            position: frame.point(along, across),
                            turns: frame.facingAcross(sign === 1 ? -1 : 1),
                            elevation: -depth,
                        },
                        0.07,
                        0.12,
                    ),
                    random.pick([1.6, 1.8, 2.2, 2.6, 3]),
                );
            }
        }
        addSkylight(context, rectAround([middle, middle], half - 0.6), { mullionSpacing: 1.5, shaftHeight: 2.4 });
        for (const x of [middle - half - 1.6, middle + half + 1.6]) {
            for (const z of [middle - half - 1.6, middle + half + 1.6]) {
                addColumn(context, [x, z], { style: 'square', radius: 0.5, material: 'boardConcrete' });
            }
        }
        // A piece set in the middle of the pit under its skylight, as the forum was built for.
        const piece = random.chance(0.45)
            ? pickPiece(context, random, 'large', context.ceilingHeight + depth - 0.4)
            : undefined;
        if (piece && Math.max(...piece.half) < 1.6)
            piece.draw({ position: [middle, middle], turns: randomTurns(random), elevation: -depth });
        else if (random.chance(0.6)) {
            // Or only a chair, set down in the middle of the pit as if for one person.
            const seat: Vec2 = [middle + random.range(-0.8, 0.8), middle + random.range(-0.8, 0.8)];
            if (context.placement.claim(rectAround(seat, 0.4)))
                (random.chance(0.8) ? addPlainChair : addToppledChair)(context, {
                    ...anyWay(random, seat, -depth),
                    pose: { yaw: random.range(-Math.PI, Math.PI) },
                });
        }
        leftBehind(context, random.integer(0, 2));
    },
};

const pillarHall: Archetype = {
    zone: 'brutalist',
    label: 'Pillar hall',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const spacing = size / 3;
        for (const x of gridCenters(size, spacing)) {
            for (const z of gridCenters(size, spacing)) {
                addColumn(context, [x, z], { style: 'square', radius: 0.62, material: 'boardConcrete' });
            }
        }
        const beamAxis = random.chance(0.5) ? 'x' : 'z';
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [beamAxis], {
            spacing,
            width: 1.3,
            depth: 1.6,
            material: 'boardConcrete',
        });
        const frame = axisFrame(otherAxis(beamAxis));
        for (const along of [spacing, spacing * 2]) {
            if (random.chance(0.75))
                addSkylight(context, frame.rect([along - 0.5, along + 0.5], [0.8, size - 0.8]), { mullionSpacing: 4 });
        }
        monument(context, 0.35);
        leftBehind(context, random.integer(2, 4));
    },
};

/**
 * A square shaft falling out of sight, crossed corner to corner by a bridge, with a stair winding down
 * its walls past landings lit by bare bulbs to the floor of the room storeys below, through a passage
 * from its foot.
 */
const abyss: Archetype = {
    zone: 'brutalist',
    label: 'Abyss',
    takesStairs: false,
    weight: 0,
    descender: { weight: 1.5, drops: [9, 18] },
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([15, 18]));
        const inset = 3;
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        const stair = {
            width: 1.5,
            ...stairOf(stairLookFor(context)),
            guard: { style: 'parapet', material: 'boardConcrete', height: 0.95 },
        } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([11.5, 15.5]),
            wall: 'boardConcrete',
            floor: 'concrete',
            stair,
        });
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        // The bridge spans the two corners the stair does not start from.
        bridgeTheAbyss(
            context,
            pit,
            wellStairEntry(pit, firstWall, stair.width),
            firstWall % 2 === 0 ? [1, 3] : [0, 2],
        );
        shaftLights(context, pit, depth);
        beamsAndSlots(context, random.chance(0.5) ? 'x' : 'z', 4);
        if (random.chance(0.6)) leftBehind(context, 1);
    },
};

/**
 * A parapet round the abyss's rim, open at the head of its stair, `entry` along it from its north-west
 * corner, and a bridge across it between two opposite `corners` (0 north-west, round clockwise from above).
 */
const bridgeTheAbyss = (context: ChunkContext, pit: Rect, entry: Vec2, corners: [number, number]): void => {
    const span = pit.x1 - pit.x0;
    const bridgeHalf = 1.1;
    const gap = bridgeHalf * Math.SQRT2;
    const perimeter = span * 4;
    const rim: Vec2[] = [
        [pit.x0, pit.z0],
        [pit.x1, pit.z0],
        [pit.x1, pit.z1],
        [pit.x0, pit.z1],
    ];
    const bridgeGaps = corners.flatMap((corner): Vec2[] =>
        corner === 0
            ? [
                  [0, gap],
                  [perimeter - gap, perimeter],
              ]
            : [[corner * span - gap, corner * span + gap]],
    );
    addPathGuard(context, rim, 0, {
        closed: true,
        style: 'parapet',
        material: 'boardConcrete',
        gaps: [...bridgeGaps, entry],
    });
    diagonalBridge(context, rim[corners[0]], rim[corners[1]], bridgeHalf);
};

/** A slab bridge from rim corner `from` to rim corner `to`, its ends resting on the floor beyond. */
const diagonalBridge = (context: ChunkContext, from: Vec2, to: Vec2, half: number): void => {
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const overhang = 1.2;
    const start = polar(from, angle, -overhang);
    addSlab(context, orientedRect(start, angle, length + overhang * 2, half * 2), 0.02, {
        thickness: 0.7,
        material: 'boardConcrete',
        guard: false,
    });
    for (const sign of [-1, 1]) {
        const edge = (along: number) => polar(polar(start, angle, along), angle + (sign * Math.PI) / 2, half - 0.1);
        addEdgeGuard(context, edge(overhang + half), edge(overhang + length - half), 0.02, {
            style: 'parapet',
            material: 'boardConcrete',
        });
    }
};

/** Bare bulbs down the shaft's walls and one hanging over its floor. */
const shaftLights = (context: ChunkContext, pit: Rect, depth: number): void => {
    const { random } = context;
    const corners: Vec2[] = [
        [pit.x1 - 0.5, pit.z0 + 0.5],
        [pit.x1 - 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z0 + 0.5],
    ];
    for (let level = 1; level * 4.2 < depth; level++) {
        const [x, z] = corners[(level - 1) % 4];
        const state = random.chance(0.2) ? 'flickering' : 'lit';
        addBareBulb(context, [x, -level * 4.2 + 2.1, z], { material: 'sodium', candela: 5, state });
    }
    const [cx, cz] = rectCenter(pit);
    addBareBulb(context, [cx + 1.5, -depth + 2.6, cz - 1.5], {
        material: 'bulbWarm',
        candela: 9,
        cableTop: -depth + 6,
    });
};

/** A square column built of stacked slabs, each turned a little further than the one below. */
const addTwistedColumn = (context: ChunkContext, center: Vec2, radius: number, [bottom, top]: Vec2, twist: number) => {
    const layers = Math.ceil((top - bottom) / 0.42);
    for (let layer = 0; layer < layers; layer++) {
        const angle = (layer / layers) * twist;
        const outline = [0, 1, 2, 3].map((corner) => polar(center, angle + (corner + 0.5) * (Math.PI / 2), radius));
        const [y0, y1] = [layer, layer + 1].map((at) => bottom + ((top - bottom) * at) / layers);
        context.mesh.prism('boardConcrete', outline, [y0, y1 - 0.03]);
    }
    context.addCircleCollider(center, radius * 0.95, { bottom, top });
    context.placement.reserve(rectAround(center, radius + 0.3));
};

const monolithGuard = { style: 'parapet', material: 'boardConcrete', height: 1 } as const;

/** Balconies in board-marked concrete, deep, behind a parapet. */
const balconyStyle: LevelStyle = {
    floor: 'polishedConcrete',
    fascia: 'boardConcrete',
    underside: 'boardConcrete',
    guard: monolithGuard,
    stair: { width: 1.5, material: 'boardConcrete' },
    depth: 2.6,
    thickness: 0.5,
};

/** How far a point stands out from the wall at `side`, and how far along it. */
const fromWall = (side: Side, [x, z]: Vec2): { depth: number; along: number } => {
    const [edge, far] = [worldConfig.wallHalfThickness, worldConfig.chunkSize - worldConfig.wallHalfThickness];
    const depth = { n: z - edge, s: far - z, w: x - edge, e: far - x }[side];
    return { depth, along: side === 'n' || side === 's' ? x : z };
};

/** The part of the outline `points` where `distance` is at least 0, as one plane cuts a convex polygon. */
const clipToDepth = (points: readonly Vec2[], distance: (point: Vec2) => number): Vec2[] =>
    points.flatMap((point, index) => {
        const next = points[(index + 1) % points.length];
        const [here, there] = [distance(point), distance(next)];
        const kept: Vec2[] = here >= 0 ? [point] : [];
        if (here >= 0 !== there >= 0) {
            const t = here / (here - there);
            kept.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]);
        }
        return kept;
    });

/**
 * From the head of a stair at `end`, facing `heading`, a slab running on until it stands on a balcony
 * along the wall of `opening`, at its level and across it: the stair's way on.
 */
const bridgeToOpening = (
    context: ChunkContext,
    opening: RaisedOpening,
    [end, heading]: [Vec2, number],
    width: number,
) => {
    const { side, level, span } = opening;
    const reach = balconyStyle.depth - 0.3;
    const slab = (length: number) => orientedRect(end, heading, length, width);
    const farthest = (length: number) =>
        Math.max(fromWall(side, slab(length)[1]).depth, fromWall(side, slab(length)[2]).depth);
    let length = 0.6;
    while (length < 12 && farthest(length) > reach) length += 0.1;
    const outline = slab(length);
    // The slab stops at the balcony's front, so its top never lies in the balcony floor's plane.
    const clipped = clipToDepth(outline, (point) => fromWall(side, point).depth - balconyStyle.depth);
    addSlab(context, clipped, level, {
        thickness: 0.5,
        material: 'boardConcrete',
        guard: false,
    });
    // Its sides are guarded up to the balcony's front, where they cross it; the front stays open between.
    const crossings = [
        [outline[0], outline[1]],
        [outline[3], outline[2]],
    ].map(([a, b]) => {
        const [p, q] = [fromWall(side, a), fromWall(side, b)];
        const t = Math.min(1, Math.max(0, (p.depth - balconyStyle.depth) / (p.depth - q.depth || 1)));
        const crossing: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        addEdgeGuard(context, a, crossing, level, monolithGuard);
        return p.along + (q.along - p.along) * t;
    });
    const gap: Vec2 = [Math.min(...crossings) - 0.05, Math.max(...crossings) + 0.05];
    const [low, high] = [worldConfig.wallHalfThickness, context.size - worldConfig.wallHalfThickness];
    const along: Vec2 = [
        Math.max(low, Math.min(span[0] - 0.6, gap[0] - 0.4)),
        Math.min(high, Math.max(span[1] + 0.6, gap[1] + 0.4)),
    ];
    addBalcony(context, side, along, level, balconyStyle, { gaps: [gap] });
    context.placement.reserve(wallFrame(side).rect(along, [0, balconyStyle.depth + 0.3]));
};

/**
 * A cliff of a stair: a switchback rising corner to corner through a towering hall, two storeys or one,
 * and a slab on from its head to a balcony and the doorway in the wall above, beside a column twisting
 * into the dark and a monolith hanging from the roof. It stands only below the one floor it climbs to.
 */
const monolithStair: Archetype = {
    zone: 'brutalist',
    label: 'Monolith stair',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { size, random } = context;
        // Its stair fills the hall: it climbs to one doorway, no more.
        const openings = raisedOpenings(context);
        const [only] = openings;
        const target = openings.length === 1 && only.level > 4.4 && only.level < 9.4 ? only : undefined;
        if (!target) {
            buildStairHall(context);
            return;
        }
        const ceiling = Math.max(random.pick([14, 16]), raisedCeiling(context, 4));
        context.raiseCeiling(ceiling);
        // Turned so the stair's head faces the doorway's wall: the frame's south wall.
        const turns = (turnsToSide(target.side) + 3) % 4;
        const at = quarterTurns(size, turns);
        const heading = -Math.PI / 4 + (turns * Math.PI) / 2;
        const head = target.level;
        const width = 2.2;
        const top = addSwitchback(context, {
            start: at([2.8, 13.2]),
            heading,
            width,
            heights: [0, head * 0.654, head],
            ...stairOf(stairLookFor(context)),
            guard: monolithGuard,
        });
        bridgeToOpening(context, target, [top.end, top.heading], width);
        const [bx, bz] = polar(top.end, top.heading, 1.6);
        addBareBulb(context, [bx, head + 2.4, bz], { material: 'sodium', candela: 7, cableTop: ceiling });
        const [lx, lz] = polar(top.end, top.heading, 1.3);
        addBareBulb(context, [lx, head - 1.6, lz], { material: 'sodium', candela: 8, cableTop: head - 0.5 });
        addTwistedColumn(context, at([4, 4]), random.range(0.9, 1.2), [0, ceiling], random.range(0.8, 1.6));
        const [mx, mz] = at([12.4, 12.4]);
        const monolith = [0, 1, 2, 3].map((corner) => polar([mx, mz], 0.5 + (corner + 0.5) * (Math.PI / 2), 1.3));
        const hangs = ceiling - random.range(4, 6);
        if (hangs > head + 2.6 || context.clearOfStairs(rectAround([mx, mz], 1.4)))
            context.mesh.prism('boardConcrete', monolith, [hangs, ceiling]);
        beamsAndSlots(context, random.chance(0.5) ? 'x' : 'z', 4);
        leftBehind(context, random.integer(0, 2));
    },
};

/**
 * Two concrete walls snaking through the hall like a riverbed, the passage between them swelling and
 * pinching, light falling across them in stripes, a long bench following one of the curves.
 */
const curvedGallery: Archetype = {
    zone: 'brutalist',
    label: 'Curved gallery',
    takesStairs: false,
    weight: 1.5,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const period = random.range(9, 12);
        const phase = random.range(0, Math.PI * 2);
        const wave = (along: number, shift: number) => Math.sin(((along / period) * 2 + shift) * Math.PI + phase);
        const path = (base: number, amplitude: number, shift: number, [from, to]: Vec2) =>
            Array.from({ length: Math.round((to - from) / 0.4) + 1 }, (_, index) => {
                const along = from + index * 0.4;
                return frame.point(along, base + amplitude * wave(along, shift));
            });
        const wall = { thickness: 0.35, material: 'boardConcrete', smooth: true } as const;
        addPathWall(context, path(middle - 3.1, 1.3, 0, [2.4, size - 2.4]), { ...wall, height: ceilingHeight });
        addPathWall(context, path(middle + 3.1, 1.3, 0.55, [2.8, size - 2.8]), {
            ...wall,
            height: random.pick([ceilingHeight, 5.5]),
        });
        addPathWall(context, path(middle - 2.2, 1.3, 0, [4, size - 4]), {
            thickness: 0.5,
            height: 0.45,
            material: 'concrete',
            smooth: true,
        });
        beamsAndSlots(context, frame.axis === 'x' ? 'z' : 'x', 3.2);
        leftBehind(context, random.integer(1, 3));
    },
};

/** Steel doors along the walls at `sides`, `height` up on a gallery, clear of the openings there. */
const steelDoorsAlong = (context: ChunkContext, sides: readonly Side[], height: number): void => {
    const { random } = context;
    for (const side of sides) {
        const span = openSpanOf(context.info.edges[side].shape);
        for (let along = 2.4; along < context.size - 2; along += random.range(3.4, 5)) {
            if (span && along + 0.55 > span[0] - 0.4 && along - 0.55 < span[1] + 0.4) continue;
            addWallPanel(context, side, [along - 0.55, along + 0.55], [height, height + 2.2], 'metalPaint', 'concrete');
        }
    }
};

/**
 * A civic atrium three storeys high: a deep concrete gallery round it on square piers, its parapet the
 * only rail, a stair doubling back up to it; steel doors along the gallery and a doorway onto the floor
 * above, slots of sky above the well. It stands only below a floor a storey up, which its gallery meets.
 */
const galleryAtrium: Archetype = {
    zone: 'brutalist',
    label: 'Gallery atrium',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { random } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(10, raisedCeiling(context, 3.6)));
        const [height, thickness, depth] = [target.level, 0.55, random.range(2.8, 3.4)];
        const { onGallery, others } = planGalleryClimb(context, height, depth, thickness);
        const chosen = [...onGallery, ...random.shuffle(others).slice(0, random.integer(1, 3))];
        const parapet = { style: 'parapet', material: 'boardConcrete' } as const;
        const gallery =
            chosen.length > 0 &&
            addGallery(context, {
                sides: chosen,
                height,
                depth,
                thickness,
                floor: 'polishedConcrete',
                fascia: 'boardConcrete',
                underside: 'boardConcrete',
                guard: parapet,
                stair: { width: 1.4, ...stairOf(stairLookFor(context)), guard: parapet },
                piers: { material: 'boardConcrete', half: 0.32, spacing: 4.2 },
            });
        if (!gallery) {
            climbTo(context, onGallery);
            pillarHall.build(context);
            return;
        }
        steelDoorsAlong(context, chosen, height);
        const { well } = gallery;
        const alongX = well.x1 - well.x0 >= well.z1 - well.z0;
        const frame = axisFrame(alongX ? 'z' : 'x');
        const [c0, c1] = alongX ? [well.x0, well.x1] : [well.z0, well.z1];
        const [a0, a1] = alongX ? [well.z0, well.z1] : [well.x0, well.x1];
        for (let across = c0 + 2; across < c1 - 1.4; across += 3.2)
            addSkylight(context, frame.rect([a0 + 0.8, a1 - 0.8], [across - 0.55, across + 0.55]), {
                mullionSpacing: 3,
                shaftHeight: 2.6,
            });
        for (const { rect } of gallery.strips) {
            const centre = rectCenter(rect);
            if (random.chance(0.7))
                addBareBulb(context, [centre[0], height - thickness - 0.6, centre[1]], {
                    state: random.chance(0.3) ? 'flickering' : 'lit',
                    cableTop: height - thickness,
                });
        }
        monument(context, 0.4);
        for (let attempt = 0; attempt < 6; attempt++) {
            planter(context, [random.range(well.x0 + 1.5, well.x1 - 1.5), random.range(well.z0 + 1.5, well.z1 - 1.5)]);
        }
        leftBehind(context, random.integer(1, 3));
    },
};

/** Rooms off a concourse: seminar rooms, cells and a lecture room, each with a door of its own onto it. */
const concourseRooms: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [2.2, 2.8],
    roomWidth: [3.4, 6.5],
    roomDepth: 5.5,
    hall: 0.05,
    door: { width: 1.2, height: 2.5 },
    locked: 0.25,
    connecting: 0.15,
};

/** Chairs round a table of half-extent `half`, or blocks of concrete where there are none, as the room's last users left them. */
const seatsAround = (context: ChunkContext, half: Vec2, along: number): void => {
    const { random } = context;
    const kind = random.weighted({ chairs: 3, blocks: 1.5, none: 1 });
    if (kind === 'none') return;

    const count = Math.max(2, Math.floor(along / 0.9));
    for (let seat = 0; seat < count; seat++) {
        for (const sign of [-1, 1]) {
            if (!random.chance(0.7)) continue;
            const at: Vec2 = [
                -along / 2 + 0.45 + seat * ((along - 0.9) / Math.max(1, count - 1)),
                sign * (half[1] + 0.35),
            ];
            const placement = nudged(random, { position: at, turns: sign < 0 ? 0 : 2 }, 0.3, 0.1);
            if (kind === 'chairs')
                addPlainChair(context, placement, random.pick(['teak', 'teak', 'woodPanel'] as const));
            else addCastBlock(context, placement);
        }
    }
};

/** A long table and nobody round it, or a slab of concrete cast as one with chairs or blocks to sit on. */
const seminarRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const { random } = context;
    const { long, axis } = roomShape(room);
    const length = Math.min(long - 2.6, 4.8);
    if (length < 1.8) return false;
    const half: Vec2 = axis === 'x' ? [length / 2 + 0.7, 1.3] : [1.3, length / 2 + 0.7];
    const centre = roomCentre(room);
    if (!freeInRoom(room, centre, half) || !context.placement.claim(rectAround(centre, half[0], half[1]))) return false;
    const turns = axis === 'x' ? 0 : 1;
    if (random.chance(0.4)) {
        context.withFrame({ position: centre, turns }, () => {
            addCastTable(context, { position: [0, 0], turns: 0, pose: askew(random, 0.05) }, [
                length,
                random.range(0.9, 1.2),
            ]);
            seatsAround(context, [length / 2, 0.55], length);
        });
        return true;
    }
    addConferenceTable(context, { position: centre, turns }, length);
    return true;
};

/** A reader's place: a desk or a cast table, a chair, a block or a stool at it, or none. */
const carrelSeat = (context: ChunkContext): void => {
    const { random } = context;
    const kind = random.weighted({ chair: 6, block: 1.5, toppled: 0.6, none: 1 });
    const at = nudged(random, { position: [0, 0.3], turns: 2 }, 0.1, 0.06);
    if (kind === 'chair') addPlainChair(context, at, random.pick(['teak', 'teak', 'woodPanel'] as const));
    else if (kind === 'block') addCastBlock(context, at);
    else if (kind === 'toppled') addToppledChair(context, at);
};

/** Desks down the long walls facing them, a chair at each, for reading with your back to the room. */
const carrels = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const cast = random.chance(0.35);
    for (const side of roomSides(room).long) {
        alongRoomWall(
            context,
            room,
            side,
            1.5,
            [1.3, 1.5],
            (placement) => {
                if (!random.chance(0.85)) return;
                const desk = turnedAround(placement);
                context.withFrame(desk, () => {
                    if (cast) addCastTable(context, { position: [0, -0.37], turns: 0 }, [1.2, 0.7]);
                    else addDesk(context, { position: [0, -0.37], turns: 0 }, random.pick([1.1, 1.2, 1.2, 1.3]), 0.7);
                    carrelSeat(context);
                });
            },
            0.75,
        );
    }
};

/** Concrete benches in rows facing the back wall, an aisle up the middle. */
const lectureRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    // The whole room's benches are cast, or none of them.
    const cast = random.chance(0.45);
    const width =
        back === 'n' || back === 's' ? room.interior.x1 - room.interior.x0 : room.interior.z1 - room.interior.z0;
    const length = Math.min(2.4, (width - 1.4) / 2 - 0.2);
    if (length < 1.2) return;
    const depth =
        (back === 'n' || back === 's' ? room.interior.z1 - room.interior.z0 : room.interior.x1 - room.interior.x0) -
        1.4;
    for (let row = 1.9; row < depth; row += 1.35)
        for (const sign of [-1, 1]) {
            const bench = claimAgainstRoomWall(context, room.rect, back, [length, 0.5], row, sign * (length / 2 + 0.6));
            if (bench && random.chance(0.9)) (cast ? addCastBench : addBench)(context, turnedAround(bench), length);
        }
};

/** Whatever was carried into a cell and left there: crates, a cable drum, a mattress, rubble. */
const storeCell = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    const wanted = random.integer(2, 5);
    for (let attempt = 0, placed = 0; attempt < 10 && placed < wanted; attempt++) {
        const kind = random.weighted({
            crates: 3,
            drum: 1.5,
            mattress: 1,
            rubble: 1.5,
            blocks: 1.2,
            table: 0.8,
            bench: 0.8,
        });
        // How far each reaches from its middle, turned any way.
        const reach = { crates: 0.7, drum: 0.8, mattress: 1.3, rubble: 1, blocks: 0.4, table: 1, bench: 1.1 }[kind];
        const at: Vec2 = [
            random.range(interior.x0 + reach, interior.x1 - reach),
            random.range(interior.z0 + reach, interior.z1 - reach),
        ];
        if (!freeInRoom(room, at, [reach, reach]) || !context.placement.claim(rectAround(at, reach))) continue;
        const placement = anyWay(random, at);
        if (kind === 'crates') addCrateStack(context, placement);
        else if (kind === 'drum') addCableDrum(context, placement, random.range(0.4, 0.55));
        else if (kind === 'mattress') addMattress(context, placement);
        else if (kind === 'blocks') addCastBlock(context, placement);
        else if (kind === 'table') addCastTable(context, placement, [random.range(1.1, 1.6), random.range(0.6, 0.8)]);
        else if (kind === 'bench') addCastBench(context, placement, random.range(1.3, 1.9));
        else addRubble(context, placement);
        placed++;
    }
};

type CellKind = 'seminar' | 'carrels' | 'lecture' | 'store' | 'bare';

/** One room off the concourse, lit by a bare bulb if it is lit at all. */
const furnishConcourseRoom = (context: ChunkContext, room: PlanRoom, ceiling: number): void => {
    const { random } = context;
    const { short, long } = roomShape(room);
    const kind = random.weighted<CellKind>({
        seminar: long >= 4.4 && short >= 2.8 ? 2.5 : 0,
        carrels: short >= 3.2 ? 2 : 0,
        lecture: short >= 3.8 && long >= 4.5 ? 1.5 : 0,
        store: 1.5,
        bare: 1,
    });
    if (kind === 'seminar' && !seminarRoom(context, room)) storeCell(context, room);
    else if (kind === 'carrels') carrels(context, room);
    else if (kind === 'lecture') lectureRoom(context, room);
    else if (kind === 'store') storeCell(context, room);
    if (!random.chance(0.8)) return;
    const [x, z] = roomCentre(room);
    const state = fixtureState(random, { flickering: 0.15, dead: 0.2 }, context.blackoutAt([x, z]));
    addBareBulb(context, [x, ceiling - random.range(0.6, 0.9), z], { state, cableTop: ceiling });
};

/**
 * A concourse eight metres high under a strip of sky, square piers down it, benches cast in the floor;
 * off it, under ceilings half as high, seminar rooms, rows of carrels, a lecture room, cells of junk.
 */
const concourse: Archetype = {
    zone: 'brutalist',
    label: 'Concourse with seminar rooms',
    weight: 2.5,
    build: (context) => {
        const { random } = context;
        const { frame, along, across, rect } = placeHall(context, [7.5, 10.5]);
        const plan = layFloorPlan(context, concourseRooms, { halls: [rect] });
        buildFloorPlan(context, plan, { leaf: 'metalPaint', casing: 'boardConcrete', leafOpen: 0.85 });
        const ceiling = halfMetres(context, [3.5, 4.5]);
        const rooms = openRooms(plan);
        for (const room of rooms) lowerRoomCeiling(context, room, ceiling, 'boardConcrete');
        const [a0, a1] = along;
        const [c0, c1] = across;
        const middle = (c0 + c1) / 2;
        addSkylight(context, frame.rect([a0 + 1, a1 - 1], [middle - 0.9, middle + 0.9]), { mullionSpacing: 2.5 });
        // Piers down both sides of a wide concourse, clear of the doors.
        if (c1 - c0 >= 9)
            for (let at = a0 + 2.5; at < a1 - 2; at += 4)
                for (const by of [c0 + 1.6, c1 - 1.6]) {
                    const centre = frame.point(at, by);
                    if (context.placement.claim(rectAround(centre, 0.9)))
                        addColumn(context, centre, { style: 'square', radius: 0.45, material: 'boardConcrete' });
                }
        for (let at = a0 + 3; at < a1 - 2.5; at += 4.5) {
            const by = middle + random.pick([-1.6, 1.6]);
            const footprint = frame.rect([at - 1.1, at + 1.1], [by - 0.5, by + 0.5]);
            if (random.chance(0.65) && context.placement.claim(footprint))
                hallBench(
                    context,
                    { position: frame.point(at, by), turns: frame.facingAcross(by < middle ? 1 : -1) },
                    2.2,
                );
        }
        monument(context, 0.3);
        leftBehind(context, random.integer(0, 2));
        for (const room of rooms) furnishConcourseRoom(context, room, ceiling);
    },
};

export const brutalistArchetypes = {
    terraceAtrium,
    sunkenForum,
    pillarHall,
    abyss,
    monolithStair,
    curvedGallery,
    galleryAtrium,
    concourse,
    ...brutalistHallArchetypes,
} satisfies Record<string, Archetype>;
