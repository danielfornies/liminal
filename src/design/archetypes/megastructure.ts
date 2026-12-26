import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { raisedOpenings } from '../../construction/elements/levels';
import { addManifold, manifoldSize } from '../../construction/elements/megaPieces';
import { addEdgeGuard, addPathGuard, addSlab } from '../../construction/elements/organic';
import { addFlight, addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addSlabPile } from '../../construction/props/outdoorProps';
import { addCableDrum } from '../../construction/props/sculptureProps';
import { addServiceDrum } from '../../construction/props/serviceProps';
import { clamp } from '../../shared/math';
import { rectAround, rectCorners } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalistKit';
import { buildStairHall, climbToTheRest, raisedCeiling, raisedOpeningWithin } from './levels';
import { slungCable } from './megastructureFacades';
import { megastructureHalls } from './megastructureHalls';
import {
    cellWalls,
    coldBulb,
    guard,
    hangingCables,
    openingRandom,
    openOntoStructure,
    overOpening,
    railing,
} from './megastructureParts';
import { megastructureSpaces } from './megastructureSpaces';
import { megastructureVistas } from './megastructureVistas';
import {
    type AxisFrame,
    alongHeading,
    anyWay,
    axisFrame,
    axisFrameTowards,
    footprintOf,
    preferredAxis,
    twinsIn,
} from './recipes';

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

/** What the builders set out along the walkways of a stretch of the structure and never came back for. */
const walkwayThings = {
    lamps: { spacing: 2.6, add: addWorkLamp },
    reels: { spacing: 1.7, add: (context, placement) => addCableDrum(context, placement, 0.27) },
    drums: { spacing: 1.5, add: addServiceDrum },
} as const satisfies Record<
    string,
    { spacing: number; add: (context: ChunkContext, placement: PropPlacement) => void }
>;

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
    for (const bridge of bridges) addSlab(context, rectCorners(bridge), 0.02, deck);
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
 * A line of one thing along the edge of a walkway `half` wide each side of `from`–`to`, set in from its rail on the
 * side `out` and evenly spaced: dead work lamps, cable reels or drums, the same all over a stretch of the structure,
 * and in most stretches nothing. It keeps off the middle of the walkway, where another may cross it.
 */
const alongTheEdge = (
    context: ChunkContext,
    [from, to]: [Vec2, Vec2],
    { half, elevation, out }: { half: number; elevation: number; out: -1 | 1 },
): void => {
    const kind = wingRandom(context.info, 'walkway').weighted({ nothing: 4, lamps: 1.5, reels: 1, drums: 1 });
    if (kind === 'nothing') return;

    const { spacing, add } = walkwayThings[kind];
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const inset = out * (half - 0.35);
    const alike = twinsIn(context);
    const count = Math.floor((length - 1.2) / spacing) + 1;
    for (let index = 0; index < count; index++) {
        const along = length / 2 + (index - (count - 1) / 2) * spacing;
        if (length > 6 && Math.abs(along - length / 2) < half + 0.6) continue;

        const [x, z] = [from[0] + (dx * along - dz * inset) / length, from[1] + (dz * along + dx * inset) / length];
        alike(() => add(context, { position: [x, z], turns: 0, elevation }));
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

/** What the builders left along one of the two bridges over `pit`, each `half` wide each side of its middle. */
const lineBridge = (context: ChunkContext, pit: Rect, half: number): void => {
    const middle = context.size / 2;
    const bridge: [Vec2, Vec2] = [
        [pit.x0 + 0.5, middle],
        [pit.x1 - 0.5, middle],
    ];
    alongTheEdge(context, bridge, { half, elevation: 0.02, out: 1 });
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
        context.raiseCeiling(random.pick([38, 44]));
        const inset = 2.6;
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        const stairWidth = 1.5;
        const stair = { width: stairWidth, ...stairOf(stairLookFor(context)), guard } as const;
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
        addPathGuard(context, rectCorners(pit), 0, {
            closed: true,
            ...guard,
            gaps: [...bridgeGaps, wellStairEntry(pit, firstWall, stairWidth)],
        });
        crossBridges(context, pit, half);
        const middle = size / 2;
        lineBridge(context, pit, half);
        leftBehind(context);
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
/** The edge of a rect's outline (as {@link rectCorners} gives it) facing each side. */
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
    addSlab(context, rectCorners(landing), height, {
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
        if (context.placement.claim(rectAround(pier, 0.9), { ignoreDoorways: true }))
            addColumn(context, pier, { style: 'pylon', radius: 0.5, material: 'megaConcrete' });
    }
};

/** What the builders left down both flanks of the landing, where the flight does not arrive and the doorway does not open. */
const lineLanding = (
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
    const [reachFrom, reachTo] = [arrival + 1.4, context.size - 3.4];
    if (reachTo - reachFrom < 1) return;

    for (const side of [-1, 1] as const) {
        const row = middle + side * Math.max(0.9, width / 2 + 0.9);
        if (row < across[0] + 0.7 || row > across[1] - 0.7) continue;

        const flank: [Vec2, Vec2] = [frame.point(reachFrom, row), frame.point(reachTo, row)];
        alongTheEdge(context, flank, { half: 0.35, elevation: height, out: 1 });
    }
};

/**
 * Whether a raised opening stands on a wall alongside a canyon climbing to `toward`: the canyon runs the
 * length of the room, so no stair could reach it.
 */
const opensAlongside = (context: ChunkContext, toward: Side): boolean => {
    const northSouth = (side: Side) => side === 'n' || side === 's';
    return raisedOpenings(context).some((opening) => northSouth(opening.side) !== northSouth(toward));
};

/**
 * A stair built for something larger than people: a broad flight climbing between parapets to a landing
 * high over the floor, and at the head of it, in the wall, the doorway to the next level of the structure.
 * It stands only below a level a storey up, which it climbs to; any other it reaches by stairs on the walls
 * at either end of the canyon, and where one opens on a wall alongside it, the room is a stair hall instead.
 */
const stairCanyon: Archetype = {
    zone: 'megastructure',
    label: 'Stair canyon',
    weight: 0,
    connector: 2,
    build: (context) => {
        const { size, random } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target || opensAlongside(context, target.side)) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(random.pick([30, 36]), raisedCeiling(context, 4)));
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
        const canyon = frame.rect([start - 1.2, size], across);
        context.placement.reserve(canyon);
        climbToTheRest(context, [target], [canyon]);
        const flight = addFlight(context, {
            start: frame.point(start, middle),
            heading: alongHeading(frame),
            width,
            from: 0,
            to: height,
            ...stairOf(stairLookFor(context)),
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
        lineLanding(context, frame, { arrival, across, middle, width, height });
        leftBehind(context);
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
        if (!context.placement.claim(footprint, { borderMargin: 0.1, ignoreOpenEdges: true })) continue;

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
        // Manifolds stand against the wall across from the great duct, where no slimmer one runs along it.
        for (const along of [3, 8, size - 3]) {
            const placement: PropPlacement = {
                position: frame.point(along, lowAtStart ? size - 1.7 : 1.7),
                turns: frame.facingAcross(lowAtStart ? -1 : 1),
            };
            if (random.chance(0.8) && context.placement.claim(footprintOf(placement, manifoldSize)))
                addManifold(context, placement, ceilingHeight - 0.6);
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
        leftBehind(context);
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
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([30, 36]));
        // Between the pillars, now and then, the roof is gone, and the structure climbs on over them.
        const open = openingRandom(context).chance(0.5);
        if (open) openOntoStructure(context, rectAround([size / 2, size / 2], 2.6));
        const hungFrom = context.ceilingHeight + (open ? overOpening : 0);
        const radius = random.range(1.1, 1.5);
        const standing: Vec2[] = [];
        for (const x of [size / 4, (size * 3) / 4]) {
            for (const z of [size / 4, (size * 3) / 4]) {
                const center: Vec2 = [x, z];
                if (!context.placement.claim(rectAround(center, radius + 0.4))) continue;

                addColumn(context, center, { style: 'pylon', radius, material: 'megaConcrete' });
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
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(2, 5), 3.5, hungFrom);
        for (let bulb = random.integer(1, 3); bulb > 0; bulb--) {
            const [x, z] = [random.range(2, size - 2), random.range(2, size - 2)];
            coldBulb(context, [x, random.range(3, 5), z], hungFrom);
        }
        if (random.chance(0.4)) {
            const position: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
            if (context.placement.claim(rectAround(position, 1.7)))
                addSlabPile(context, anyWay(random, position), 'megaConcrete');
        }
        leftBehind(context);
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
    ...megastructureSpaces,
    ...megastructureHalls,
    ...megastructureVistas,
} satisfies Record<string, Archetype>;
