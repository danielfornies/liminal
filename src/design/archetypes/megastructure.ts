import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBareBulb, type FixtureState } from '../../construction/elements/lighting';
import { addEdgeGuard, addPathGuard, addShaft, addSlab } from '../../construction/elements/organic';
import { addFlight, addWellStair } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addSlabPile } from '../../construction/props/outdoorProps';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, fixtureState, preferredAxis, randomTurns, solidSides } from './recipes';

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

/**
 * A void falling further than the light reaches, crossed by two grated bridges meeting over its middle,
 * cables hanging down into it from a ceiling lost in haze, and a stair winding down its walls past cold
 * bulbs to a floor no one has reason to visit.
 */
const voidCrossing: Archetype = {
    zone: 'megastructure',
    label: 'Void crossing',
    weight: 2.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([24, 28]));
        const inset = 2.6;
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        const depth = random.pick([18, 22]);
        const stairWidth = 1.5;
        addShaft(context, pit, { depth, wall: 'megaPanel', floor: 'megaFloor' });
        addWellStair(context, pit, { width: stairWidth, from: 0, to: -depth, material: 'megaConcrete', guard });
        const span = pit.x1 - pit.x0;
        const half = 0.8;
        const bridgeGaps = [0, 1, 2, 3].map(
            (index): Vec2 => [index * span + span / 2 - half, index * span + span / 2 + half],
        );
        addPathGuard(context, cornersOf(pit), 0, {
            closed: true,
            ...guard,
            gaps: [...bridgeGaps, [span * 4 - stairWidth, span * 4]],
        });
        crossBridges(context, pit, half);
        const middle = size / 2;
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
const addLanding = (
    context: ChunkContext,
    frame: AxisFrame,
    {
        along,
        middle,
        half,
        width,
        height,
    }: { along: Vec2; middle: number; half: number; width: number; height: number },
): void => {
    const landing = frame.rect(along, [middle - half, middle + half]);
    addSlab(context, cornersOf(landing), height, {
        thickness: 0.8,
        material: 'megaFloor',
        sideMaterial: 'megaConcrete',
        guard,
        openEdges: [frame.axis === 'x' ? 3 : 0],
    });
    for (const [from, to] of [
        [middle - half, middle - width / 2],
        [middle + width / 2, middle + half],
    ])
        addEdgeGuard(context, frame.point(along[0], from), frame.point(along[0], to), height, guard);
    for (const across of [middle - half + 0.4, middle + half - 0.4]) {
        const pier = frame.point(along[1] - 2.2, across);
        if (context.placement.claim(rectAround(pier, 0.7), { ignoreDoorways: true }))
            addColumn(context, pier, { style: 'square', radius: 0.5, material: 'megaConcrete' });
    }
};

/**
 * A slab of concrete standing on a landing `height` up, `along` the frame, with a doorway cut into it:
 * dark, and nothing behind it. A bulb hangs in front of it.
 */
const doorToNowhere = (context: ChunkContext, frame: AxisFrame, along: number, middle: number, height: number) => {
    const wall = frame.rect([along - 0.25, along + 0.25], [middle - 2.2, middle + 2.2]);
    const door = frame.rect([along - 0.27, along - 0.24], [middle - 0.65, middle + 0.65]);
    context.mesh.box('megaConcrete', [wall.x0, height, wall.z0], [wall.x1, height + 5.5, wall.z1]);
    context.mesh.box('darkPaint', [door.x0, height, door.z0], [door.x1, height + 2.4, door.z1]);
    context.addBoxCollider(wall, { bottom: height, top: height + 5.5 });
    const [x, z] = frame.point(along - 1.4, middle);
    coldBulb(context, [x, height + 3.2, z], height + 5.5);
};

/**
 * A stair built for something larger than people: a broad flight climbing between parapets to a landing
 * high over the floor, and at the head of it a doorway in a slab of concrete that opens onto nothing.
 */
const stairCanyon: Archetype = {
    zone: 'megastructure',
    label: 'Stair canyon',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([18, 22]));
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2 + random.range(-1, 1);
        const [width, height] = [random.range(3.2, 4.4), random.pick([4.68, 5.4])];
        const start = 2.4;
        const flight = addFlight(context, {
            start: frame.point(start, middle),
            heading: frame.axis === 'x' ? 0 : Math.PI / 2,
            width,
            from: 0,
            to: height,
            material: 'megaConcrete',
            support: { kind: 'solid', base: 0 },
            left: guard,
            right: guard,
        });
        const arrival = start + flight.length;
        const landingEnd = Math.min(size - 1.4, arrival + 3.6);
        addLanding(context, frame, { along: [arrival, landingEnd], middle, half: width / 2 + 1.2, width, height });
        doorToNowhere(context, frame, landingEnd - 0.35, middle, height);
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
        highLines(context, frame, lowAtStart ? size - 0.5 : 0.5, lowAtStart ? -1 : 1);
        for (let cable = random.integer(3, 6); cable > 0; cable--) {
            const along = random.range(1, size - 1);
            const [a, b] = [frame.point(along, 0.3), frame.point(along + random.range(-2, 2), size - 0.3)];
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
                addSlabPile(context, { position, turns: randomTurns(random) }, 'megaConcrete');
        }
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
        for (const x of [size / 4, (size * 3) / 4]) {
            for (const z of [size / 4, (size * 3) / 4]) {
                const center: Vec2 = [x, z];
                if (!context.placement.claim(rectAround(center, radius + 0.2))) continue;

                addColumn(context, center, { style: 'square', radius, material: 'megaPanel' });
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
                addSlabPile(context, { position, turns: randomTurns(random) }, 'megaConcrete');
        }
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
