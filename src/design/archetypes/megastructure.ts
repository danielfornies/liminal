import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addBareBulb, type FixtureState } from '../../construction/elements/lighting';
import { addEdgeGuard, addPathGuard, addSlab } from '../../construction/elements/organic';
import { addFlight, addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addSlabPile } from '../../construction/props/outdoorProps';
import {
    addCableDrum,
    addCrateStack,
    addFallenBarrier,
    addPipeOffcuts,
    addRubble,
} from '../../construction/props/sculptureProps';
import { addServiceDrum, addWetFloorSign } from '../../construction/props/serviceProps';
import { addSmallThing, smallThingReach } from '../../construction/props/smallThings';
import { clamp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import { buildStairHall, climbToTheRest, raisedCeiling, raisedOpeningWithin } from './levels';
import {
    type AxisFrame,
    alongHeading,
    anyWay,
    askew,
    axisFrame,
    axisFrameTowards,
    fixtureState,
    preferredAxis,
    solidSides,
} from './recipes';

/**
 * A builders' trestle: a plank or two on a pair of sawhorses left in the structure, a hard hat, a flask or a
 * toolbox on it, the rest of the plank bare to leave things on.
 */
const addTrestle = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const length = random.range(1.2, 1.9);
        const half = length / 2;
        const height = random.range(0.72, 0.88);
        const wood = random.pick(['woodPanel', 'teak', 'metalRust', 'metalDark'] as const);
        for (const x of [-half + 0.25, half - 0.25]) {
            for (const side of [-1, 1]) {
                mesh.tube('woodPanel', [x, height - 0.05, 0], [x, 0, side * 0.28], 0.025, 5);
            }
            mesh.box('woodPanel', [x - 0.03, height - 0.1, -0.06], [x + 0.03, height - 0.05, 0.06]);
        }
        const planks = random.integer(1, 2);
        for (let plank = 0; plank < planks; plank++) {
            const z = (plank - (planks - 1) / 2) * 0.24;
            mesh.box(wood, [-half, height - 0.05, z - 0.11], [half, height, z + 0.11]);
        }
        const depth = planks * 0.24;
        const left = random.pick(['hardHat', 'toolbox', 'thermos', 'lunchbox', 'gloves', 'rag', 'none'] as const);
        let end = half - 0.05;
        if (left !== 'none') {
            addSmallThing(context, { position: [half - 0.2, 0], turns: 0, elevation: height }, left, random);
            end = half - 0.2 - smallThingReach[left];
        }
        context.addSurface({ x0: -half + 0.05, z0: -depth / 2 + 0.03, x1: end, z1: depth / 2 - 0.03 }, height, 'table');
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
    });

/** A work lamp on its tripod, its cable trailing away, long dead. */
const addWorkLamp = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = random.range(1.2, 1.7);
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + 0.5;
            mesh.tube('metalDark', [0, top - 0.2, 0], [Math.cos(angle) * 0.4, 0, Math.sin(angle) * 0.4], 0.012, 5);
        }
        mesh.tube('metalDark', [0, top - 0.2, 0], [0, top, 0], 0.016, 5);
        mesh.roundedBox('plasticYellow', [-0.18, top, -0.05], [0.18, top + 0.3, 0.05], 0.02, 1);
        mesh.tube('cable', [0, 0.6, 0.02], [random.range(0.5, 1.2), 0.01, random.range(-0.5, 0.5)], 0.01, 4);
        context.addCircleCollider([0, 0], 0.3);
    });

/**
 * One thing the builders left on a floor or walkway at `elevation`: a drum, a trestle, a lamp, a sign, a reel,
 * crates, offcuts or a heap of rubble, and sometimes `narrow` kinds only.
 */
const leaveSiteThing = (context: ChunkContext, placement: PropPlacement, narrow: boolean): void => {
    const { random } = context;
    const kind = random.weighted(
        narrow
            ? { reel: 2, rubble: 1.5, drum: 1.4, lamp: 1, sign: 0.8 }
            : { reel: 2, crates: 2, pipes: 2, rubble: 1.5, barrier: 0.6, drum: 1.8, trestle: 1.8, lamp: 1, sign: 0.8 },
    );
    if (kind === 'reel') addCableDrum(context, placement, random.range(0.22, 0.32));
    else if (kind === 'crates') addCrateStack(context, placement);
    else if (kind === 'pipes') addPipeOffcuts(context, placement, random.pick(['metalRust', 'metalDark'] as const));
    else if (kind === 'rubble') addRubble(context, placement, random.range(0.22, 0.32), 'megaConcrete');
    else if (kind === 'drum') addServiceDrum(context, placement);
    else if (kind === 'trestle') addTrestle(context, placement);
    else if (kind === 'lamp') addWorkLamp(context, placement);
    else if (kind === 'sign') addWetFloorSign(context, placement);
    else addFallenBarrier(context, placement);
};

/**
 * Small things dropped on a walkway at `elevation` inside `area`, a hard hat, a flask, a glove, left where a
 * hand let go. On a floor that is `claimed`, each takes its own patch of it.
 */
const dropSmallThings = (
    context: ChunkContext,
    area: Rect,
    elevation: number,
    count: number,
    claimed = false,
): void => {
    const { random } = context;
    for (let item = 0; item < count; item++) {
        const thing = random.pick(['hardHat', 'thermos', 'gloves', 'rag', 'paintTin', 'lunchbox', 'tapeRoll'] as const);
        const position: Vec2 = [random.range(area.x0, area.x1), random.range(area.z0, area.z1)];
        if (claimed && !context.placement.claim(rectAround(position, smallThingReach[thing] + 0.05))) continue;

        addSmallThing(context, anyWay(random, position, elevation), thing, random);
    }
};

const guard = { style: 'parapet', material: 'megaConcrete', height: 1 } as const;
const railing = { style: 'railing', material: 'metalDark', height: 1.05 } as const;

/** A cold bulb somewhere in the structure, more likely dead or failing than not. */
const coldBulb = (context: ChunkContext, position: Vec3, cableTop?: number): void => {
    const state: FixtureState = fixtureState(context.random, { flickering: 0.25, dead: 0.3 });
    addBareBulb(context, position, { material: 'coldLight', candela: 7, state, cableTop });
};

/**
 * The face of a solid wall above head height, honeycombed with dark cells like dwellings cut into a cliff,
 * each with a lip of a ledge, one in a great many still lit.
 */
const cellWall = (context: ChunkContext, side: Side, [bottom, top]: Vec2): void => {
    const { random, mesh, size } = context;
    const [width, height] = [random.range(0.9, 1.4), random.range(1.4, 2)];
    const [columnGap, rowGap] = [random.range(0.5, 1.2), random.range(0.7, 1.4)];
    for (let y = bottom; y + height < top; y += height + rowGap) {
        const shift = random.range(0, columnGap);
        for (let along = 0.6 + shift; along + width < size - 0.6; along += width + columnGap) {
            if (random.chance(0.18)) continue;

            const lit = random.chance(0.025);
            mesh.box(
                lit ? 'litWindow' : 'darkPaint',
                wallFacePoint(side, along, y, -0.01),
                wallFacePoint(side, along + width, y + height, 0.02),
            );
            mesh.box(
                'megaConcrete',
                wallFacePoint(side, along - 0.08, y - 0.12, 0),
                wallFacePoint(side, along + width + 0.08, y, 0.3),
            );
        }
    }
};

/** Cells on every solid wall of the chunk, from `bottom` up to near the ceiling. */
const cellWalls = (context: ChunkContext, bottom = 4.4): void => {
    for (const side of solidSides(context)) cellWall(context, side, [bottom, context.ceilingHeight - 1]);
};

/** Cables hanging from the dark overhead, down to `lowest` or a little above it, slightly askew. */
const hangingCables = (context: ChunkContext, area: Rect, count: number, lowest: number): void => {
    const { random, mesh, ceilingHeight } = context;
    for (let cable = 0; cable < count; cable++) {
        const [x, z] = [random.range(area.x0, area.x1), random.range(area.z0, area.z1)];
        const bottom = lowest + random.range(0, 5);
        const drift: Vec2 = [random.range(-0.6, 0.6), random.range(-0.6, 0.6)];
        mesh.tube('cable', [x, ceilingHeight, z], [x + drift[0], bottom, z + drift[1]], random.range(0.03, 0.11), 5);
    }
};

/** Cables slung between two points, sagging into a catenary `sag` metres deep. */
const slungCable = (context: ChunkContext, from: Vec3, to: Vec3, sag: number, radius: number): void => {
    const pieces = context.mesh.segments(10, 5);
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    for (let piece = 0; piece < pieces; piece++)
        context.mesh.tube('cable', at(piece / pieces), at((piece + 1) / pieces), radius, 5);
};

/** A rectangle's corners, in order round it. */
const cornersOf = (rect: Rect): Vec2[] => [
    [rect.x0, rect.z0],
    [rect.x1, rect.z0],
    [rect.x1, rect.z1],
    [rect.x0, rect.z1],
];

/**
 * Two grated bridges `half * 2` wide crossing over the middle of `pit` from rim to rim, railed along both
 * sides but where they meet.
 */
const crossBridges = (context: ChunkContext, pit: Rect, half: number): void => {
    const middle = context.size / 2;
    const deck = { thickness: 0.6, material: 'grating', sideMaterial: 'megaConcrete', guard: false } as const;
    const overhang = 0.9;
    const bridges: Rect[] = [
        { x0: middle - half, z0: pit.z0 - overhang, x1: middle + half, z1: pit.z1 + overhang },
        { x0: pit.x0 - overhang, z0: middle - half, x1: middle - half, z1: middle + half },
        { x0: middle + half, z0: middle - half, x1: pit.x1 + overhang, z1: middle + half },
    ];
    for (const bridge of bridges) addSlab(context, cornersOf(bridge), 0.02, deck);
    for (const sign of [-1, 1]) {
        const edge = middle + sign * (half - 0.05);
        for (const [from, to] of [
            [pit.z0, middle - half],
            [middle + half, pit.z1],
        ]) {
            addEdgeGuard(context, [edge, from], [edge, to], 0.02, railing);
            addEdgeGuard(context, [from, edge], [to, edge], 0.02, railing);
        }
    }
};

/**
 * Things the builders left at the edge of a walkway at `elevation`, `count` of them along `from`–`to` on
 * set in from the rail on either side: a cable reel, a few crates, offcuts of pipe, a rubble of concrete.
 * On a `narrow` bridge only the smallest, so the way past stays open.
 */
const alongTheEdge = (
    context: ChunkContext,
    [from, to]: [Vec2, Vec2],
    count: number,
    { half, elevation, narrow }: { half: number; elevation: number; narrow: boolean },
): void => {
    const { random } = context;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const normal: Vec2 = [-dz / length, dx / length];
    const placed: Vec2[] = [];
    for (let item = 0; item < count; item++) {
        const t = narrow ? random.pick([random.range(0.12, 0.3), random.range(0.7, 0.88)]) : random.range(0.15, 0.85);
        const side = random.chance(0.5) ? 1 : -1;
        const out = side * (half - (narrow ? 0.5 : 0.7) - random.range(0, 0.1));
        const position: Vec2 = [from[0] + dx * t + normal[0] * out, from[1] + dz * t + normal[1] * out];
        // Each piece is dropped clear of the others.
        if (placed.some(([x, z]) => Math.hypot(x - position[0], z - position[1]) < 1)) continue;
        placed.push(position);
        const placement = { ...anyWay(random, position, elevation), pose: askew(random, Math.PI / 4) };
        leaveSiteThing(context, placement, narrow);
    }
};

/** Cold bulbs down a shaft's corners every five metres of its `depth`, and one over its middle. */
const shaftBulbs = (context: ChunkContext, pit: Rect, depth: number): void => {
    const corners: Vec2[] = [
        [pit.x1 - 0.5, pit.z0 + 0.5],
        [pit.x1 - 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z0 + 0.5],
    ];
    for (let level = 1; level * 5 < depth; level++) {
        const [x, z] = corners[(level - 1) % 4];
        coldBulb(context, [x, -level * 5 + 2.2, z]);
    }
    const middle = context.size / 2;
    coldBulb(context, [middle + 0.4, 2.6, middle + 0.4], 7);
};

/** Reels and rubble along the two bridges over `pit`, each `half` wide each side of its middle. */
const bridgeLitter = (context: ChunkContext, pit: Rect, half: number): void => {
    const { random, size } = context;
    const middle = size / 2;
    const rim = (along: number): [Vec2, Vec2] => [
        [pit.x0 - 0.5, along],
        [pit.x1 + 0.5, along],
    ];
    const edge = { half, elevation: 0.02, narrow: true };
    if (random.chance(0.7)) alongTheEdge(context, rim(middle), random.integer(1, 3), edge);
    if (random.chance(0.5))
        dropSmallThings(
            context,
            { x0: pit.x0, z0: middle - half + 0.2, x1: pit.x1, z1: middle + half - 0.2 },
            0.02,
            random.integer(1, 2),
        );
    if (random.chance(0.7))
        alongTheEdge(
            context,
            [
                [middle, pit.z0 - 0.5],
                [middle, pit.z1 + 0.5],
            ],
            random.integer(1, 3),
            edge,
        );
};

/**
 * A void falling further than the light reaches, crossed by two grated bridges meeting over its middle,
 * cables hanging down into it from a ceiling lost in haze, and a stair winding down its walls past cold
 * bulbs to a floor no one has reason to visit.
 */
const voidCrossing: Archetype = {
    zone: 'megastructure',
    label: 'Void crossing',
    takesStairs: false,
    weight: 0,
    descender: { weight: 2.5, drops: [9, 22.5] },
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([24, 28]));
        const inset = 2.6;
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        const stairWidth = 1.5;
        const stair = { width: stairWidth, material: 'megaConcrete', guard } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([18, 22]),
            wall: 'megaPanel',
            floor: 'megaFloor',
            stair,
        });
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        const span = pit.x1 - pit.x0;
        const half = 0.8;
        const bridgeGaps = [0, 1, 2, 3].map(
            (index): Vec2 => [index * span + span / 2 - half, index * span + span / 2 + half],
        );
        addPathGuard(context, cornersOf(pit), 0, {
            closed: true,
            ...guard,
            gaps: [...bridgeGaps, wellStairEntry(pit, firstWall, stairWidth)],
        });
        crossBridges(context, pit, half);
        const middle = size / 2;
        bridgeLitter(context, pit, half);
        if (random.chance(0.5)) leftBehind(context, 1);
        const [near, far]: Vec2[] = [
            [pit.x0 + stairWidth + 0.6, middle - half - 0.6],
            [middle + half + 0.6, pit.x1 - stairWidth - 0.6],
        ];
        for (const [x0, x1] of [near, far])
            for (const [z0, z1] of [near, far])
                hangingCables(context, { x0, z0, x1, z1 }, random.integer(1, 3), -depth + 3);
        shaftBulbs(context, pit, depth);
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [random.chance(0.5) ? 'x' : 'z'], {
            spacing: 5.3,
            width: 1,
            depth: 2.4,
            material: 'megaConcrete',
        });
        cellWalls(context, 3.6);
    },
};

/**
 * A landing `height` up, from `along[0]` (where a flight `width` wide arrives in the middle of its edge)
 * to `along[1]`, `half` either side of `middle` across, guarded all round but where the flight meets it.
 */
/** The edge of a rect's outline (as {@link cornersOf} gives it) facing each side. */
const edgeFacing: Record<Side, number> = { n: 0, e: 1, s: 2, w: 3 };

const addLanding = (
    context: ChunkContext,
    frame: AxisFrame,
    {
        along,
        across,
        middle,
        width,
        height,
    }: { along: Vec2; across: Vec2; middle: number; width: number; height: number },
): void => {
    const landing = frame.rect(along, across);
    addSlab(context, cornersOf(landing), height, {
        thickness: 0.8,
        material: 'megaFloor',
        sideMaterial: 'megaConcrete',
        guard,
        // Open where the flight arrives, and at the far wall, where the doorway it climbs to opens.
        openEdges: [edgeFacing[frame.startSide], edgeFacing[frame.endSide]],
    });
    for (const [from, to] of [
        [across[0], middle - width / 2],
        [middle + width / 2, across[1]],
    ])
        addEdgeGuard(context, frame.point(along[0], from), frame.point(along[0], to), height, guard);
    for (const offset of [across[0] + 0.4, across[1] - 0.4]) {
        const pier = frame.point(along[1] - 2.2, offset);
        if (context.placement.claim(rectAround(pier, 0.7), { ignoreDoorways: true }))
            addColumn(context, pier, { style: 'square', radius: 0.5, material: 'megaConcrete' });
    }
};

/** Things left on the landing's flanks, where the flight does not arrive and the doorway does not open. */
const landingLitter = (
    context: ChunkContext,
    frame: AxisFrame,
    {
        arrival,
        across,
        middle,
        width,
        height,
    }: { arrival: number; across: Vec2; middle: number; width: number; height: number },
): void => {
    const { random, size } = context;
    const flank = Math.max(0.9, width / 2 + 0.9);
    for (const side of [-1, 1]) {
        if (random.chance(0.45)) continue;
        const [reachFrom, reachTo] = [arrival + 1.4, size - 3.4];
        if (reachTo - reachFrom < 1) continue;
        const row = middle + side * (flank + random.range(0, 0.4));
        if (row < across[0] + 0.7 || row > across[1] - 0.7) continue;
        alongTheEdge(context, [frame.point(reachFrom, row), frame.point(reachTo, row)], random.integer(1, 2), {
            half: 0.4,
            elevation: height,
            narrow: false,
        });
    }
    if (random.chance(0.5)) {
        const [a, b] = [frame.point(arrival + 1.2, across[0] + 0.8), frame.point(size - 3.6, across[1] - 0.8)];
        const area = {
            x0: Math.min(a[0], b[0]),
            z0: Math.min(a[1], b[1]),
            x1: Math.max(a[0], b[0]),
            z1: Math.max(a[1], b[1]),
        };
        dropSmallThings(context, area, height, random.integer(1, 3));
    }
};

/**
 * A stair built for something larger than people: a broad flight climbing between parapets to a landing
 * high over the floor, and at the head of it, in the wall, the doorway to the next level of the structure.
 * It stands only below a level a storey up, which it climbs to; any other it reaches by stairs on the walls.
 */
const stairCanyon: Archetype = {
    zone: 'megastructure',
    label: 'Stair canyon',
    weight: 0,
    connector: 2,
    build: (context) => {
        const { size, random } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(random.pick([18, 22]), raisedCeiling(context, 4)));
        const frame = axisFrameTowards(target.side);
        const [width, height] = [random.range(3.2, 4.4), target.level];
        const middle = Math.min(
            size - width / 2 - 1.6,
            Math.max(width / 2 + 1.6, (target.span[0] + target.span[1]) / 2),
        );
        const across: Vec2 = [
            Math.max(0.4, Math.min(middle - width / 2 - 1.2, target.span[0] - 0.3)),
            Math.min(size - 0.4, Math.max(middle + width / 2 + 1.2, target.span[1] + 0.3)),
        ];
        const start = 2.4;
        // Its own flight and landing come first; stairs to any other raised opening go round them.
        context.placement.reserve(frame.rect([start - 1.2, size], across));
        climbToTheRest(context, [target]);
        const flight = addFlight(context, {
            start: frame.point(start, middle),
            heading: alongHeading(frame),
            width,
            from: 0,
            to: height,
            material: 'megaConcrete',
            support: { kind: 'solid', base: 0 },
            left: guard,
            right: guard,
        });
        const arrival = start + flight.length;
        addLanding(context, frame, {
            along: [arrival, size - worldConfig.wallHalfThickness],
            across,
            middle,
            width,
            height,
        });
        landingLitter(context, frame, { arrival, across, middle, width, height });
        leftBehind(context, random.integer(0, 2));
        const [lx, lz] = frame.point(size - 2.4, middle);
        coldBulb(context, [lx, height + 3.2, lz], context.ceilingHeight);
        const flightFoot = frame.point(start - 1, middle + width / 2 + 1.6);
        coldBulb(context, [flightFoot[0], 3.4, flightFoot[1]], context.ceilingHeight);
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(4, 8), height + 3);
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [frame.axis === 'x' ? 'z' : 'x'], {
            spacing: 4,
            width: 0.9,
            depth: 2,
            material: 'megaConcrete',
        });
        cellWalls(context);
    },
};

/**
 * A duct `radius` in radius lying along the frame at `across` on concrete saddles, banded where it rests,
 * running the chunk's length or, where a doorway is in the way, stopping short of both ends.
 */
const groundDuct = (context: ChunkContext, frame: AxisFrame, across: number, radius: number): void => {
    const { mesh, size } = context;
    const axle = radius + 0.5;
    for (const range of [
        [0.4, size - 0.4],
        [2.8, size - 2.8],
    ] as Vec2[]) {
        const footprint = frame.rect(range, [across - radius - 0.1, across + radius + 0.1]);
        if (!context.placement.claim(footprint, { borderMargin: 0.1 })) continue;

        const [a, b] = [frame.point(range[0], across), frame.point(range[1], across)];
        mesh.tube('metalRust', [a[0], axle, a[1]], [b[0], axle, b[1]], radius, 14, true);
        for (let along = range[0] + 1; along < range[1] - 0.5; along += 3.2) {
            const saddle = frame.rect([along - 0.3, along + 0.3], [across - radius * 0.8, across + radius * 0.8]);
            mesh.box('megaConcrete', [saddle.x0, 0, saddle.z0], [saddle.x1, 0.7, saddle.z1], ['bottom']);
            const [x, z] = frame.point(along + 0.4, across);
            mesh.torus('metalDark', [x, axle, z], radius + 0.03, 0.04, { axis: frame.axis });
        }
        context.addBoxCollider(footprint);
        return;
    }
};

/** A bundle of service lines high along the wall at `across`, one above another, staggered off the wall. */
const highLines = (context: ChunkContext, frame: AxisFrame, across: number, outward: 1 | -1): void => {
    const { random, size, ceilingHeight, mesh } = context;
    for (let line = random.integer(3, 6) - 1; line >= 0; line--) {
        const y = ceilingHeight - 2 - line * random.range(0.5, 0.9);
        const offset = outward * (line % 2) * 0.35;
        const [a, b] = [frame.point(0.1, across + offset), frame.point(size - 0.1, across + offset)];
        const material = random.pick(['metalDark', 'metalRust', 'metalPaint'] as const);
        mesh.tube(material, [a[0], y, a[1]], [b[0], y, b[1]], random.range(0.08, 0.22), 8);
    }
};

/** `count` things the builders left standing about the floor, each clear of the others and the way through. */
const siteThings = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    for (let item = 0; item < count; item++) {
        const position: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
        if (!context.placement.claim(rectAround(position, 0.9))) continue;

        leaveSiteThing(context, { ...anyWay(random, position), pose: askew(random, 0.12) }, false);
    }
    if (random.chance(0.4))
        dropSmallThings(context, { x0: 2, z0: 2, x1: size - 2, z1: size - 2 }, 0, random.integer(1, 3), true);
};

/**
 * A gallery of pipes: ducts as wide as a corridor lying on concrete saddles along one wall, a bundle of
 * smaller lines high on the other, cables slung across between them, and a drain channel down the middle.
 */
const pipeGallery: Archetype = {
    zone: 'megastructure',
    label: 'Pipe gallery',
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const lowAtStart = random.chance(0.5);
        const radius = random.range(0.8, 1.2);
        groundDuct(context, frame, lowAtStart ? 0.4 + radius : size - 0.4 - radius, radius);
        // Sometimes a slimmer duct runs along the other wall too, so the gallery is a lane between two.
        if (random.chance(0.3)) {
            const slim = random.range(0.4, 0.6);
            groundDuct(context, frame, lowAtStart ? size - 0.4 - slim : 0.4 + slim, slim);
        }
        highLines(context, frame, lowAtStart ? size - 0.5 : 0.5, lowAtStart ? -1 : 1);
        for (let cable = random.integer(3, 6); cable > 0; cable--) {
            const along = random.range(1, size - 1);
            const [a, b] = [
                frame.point(along, 0.3),
                frame.point(clamp(along + random.range(-2, 2), 0.3, size - 0.3), size - 0.3),
            ];
            const top = ceilingHeight - random.range(1, 3);
            const end: Vec3 = [b[0], top + random.range(-1, 1), b[1]];
            slungCable(context, [a[0], top, a[1]], end, random.range(1.5, 4), random.range(0.025, 0.07));
        }
        context.mesh.level('grating', frame.rect([0.2, size - 0.2], [size / 2 - 0.3, size / 2 + 0.3]), 0.005);
        for (let along = 3; along < size - 1; along += random.range(5, 7)) {
            const [x, z] = frame.point(along, size / 2 + random.range(-2, 2));
            coldBulb(context, [x, random.range(3.4, 4.6), z], ceilingHeight);
        }
        if (random.chance(0.5)) {
            const position = frame.point(random.range(4, 12), lowAtStart ? size - 3 : 3);
            if (context.placement.claim(rectAround(position, 1.7)))
                addSlabPile(context, anyWay(random, position), 'megaConcrete');
        }
        siteThings(context, random.integer(0, 3));
        leftBehind(context, random.integer(1, 3));
        cellWalls(context, 5.4);
    },
};

/**
 * Pillars too big for any building, standing in a grid that fades into the haze, a cable or two slung
 * between them, and nothing else: no reason for the hall, and no end to it.
 */
const colonnade: Archetype = {
    zone: 'megastructure',
    label: 'Colossal colonnade',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([16, 20]));
        const radius = random.range(1.1, 1.5);
        const standing: Vec2[] = [];
        const style = random.chance(0.35) ? 'round' : 'square';
        for (const x of [size / 4, (size * 3) / 4]) {
            for (const z of [size / 4, (size * 3) / 4]) {
                const center: Vec2 = [x, z];
                if (!context.placement.claim(rectAround(center, radius + 0.2))) continue;

                addColumn(context, center, { style, radius, material: 'megaPanel' });
                standing.push(center);
            }
        }
        for (let index = 0; index + 1 < standing.length; index++) {
            if (!random.chance(0.7)) continue;
            const [a, b] = [standing[index], standing[index + 1]];
            const y = random.range(9, context.ceilingHeight - 2);
            slungCable(
                context,
                [a[0], y, a[1]],
                [b[0], y + random.range(-1.5, 1.5), b[1]],
                random.range(1.5, 3.5),
                0.06,
            );
        }
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(2, 5), 3.5);
        for (let bulb = random.integer(1, 3); bulb > 0; bulb--) {
            const [x, z] = [random.range(2, size - 2), random.range(2, size - 2)];
            coldBulb(context, [x, random.range(3, 5), z], context.ceilingHeight);
        }
        if (random.chance(0.4)) {
            const position: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
            if (context.placement.claim(rectAround(position, 1.7)))
                addSlabPile(context, anyWay(random, position), 'megaConcrete');
        }
        siteThings(context, random.integer(0, 2));
        leftBehind(context, random.integer(0, 3));
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, ['x', 'z'], {
            spacing: size / 2,
            width: 1.4,
            depth: 2.2,
            material: 'megaConcrete',
        });
        cellWalls(context);
    },
};

export const megastructureArchetypes = {
    voidCrossing,
    stairCanyon,
    pipeGallery,
    colonnade,
} satisfies Record<string, Archetype>;
