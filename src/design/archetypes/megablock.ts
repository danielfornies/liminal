import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addNeonTube } from '../../construction/elements/fittings';
import { behaviorOf } from '../../construction/elements/lighting';
import {
    addCrateStack,
    addDumpster,
    addStreetLamp,
    addTrashBags,
    addVendingMachine,
    addWheelieBin,
} from '../../construction/props/cityProps';
import { addBench } from '../../construction/props/spaProps';
import {
    addAdvert,
    addAirConditioner,
    addBladeSign,
    addFoodStall,
    addLightColumn,
    addOverheadCables,
    addPipeRiser,
    addPuddle,
    addSkyBridge,
    addSteamVent,
    addWindowRows,
    type Face,
    faceBox,
    type HoloColor,
} from '../../construction/props/sprawlProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, fixtureState, isSolidAt, preferredAxis, randomTurns, turnsToward } from './recipes';

const wall = worldConfig.wallHalfThickness;
const holoColors = ['holoCyan', 'holoMagenta', 'holoAmber'] as const satisfies readonly HoloColor[];

/** A stretch of vertical surface to dress: where it is, how much of it there is, and how high it goes. */
type Elevation = { face: Face; along: Vec2; height: number; base?: number };

/** The footprint of a block standing against the edge at `side`, `depth` metres deep over `along`. */
const bandRect = (side: Side, along: Vec2, depth: number, size: number): Rect =>
    ({
        n: rectOf(along[0], 0, along[1], depth),
        s: rectOf(along[0], size - depth, along[1], size),
        w: rectOf(0, along[0], depth, along[1]),
        e: rectOf(size - depth, along[0], size, along[1]),
    })[side];

/** A free-standing mass of the megablocks, panelled below head height and cast concrete above, rising to `top`. */
const addMass = (context: ChunkContext, rect: Rect, top: number, base = 0): void => {
    const { mesh } = context;
    const panelTop = base + 4.6;
    mesh.box('blockPanel', [rect.x0, base, rect.z0], [rect.x1, Math.min(panelTop, top), rect.z1], ['top', 'bottom']);
    if (top > panelTop)
        mesh.box('blockConcrete', [rect.x0, panelTop, rect.z0], [rect.x1, top, rect.z1], ['top', 'bottom']);
    mesh.box(
        'concrete',
        [rect.x0 - 0.06, panelTop - 0.1, rect.z0 - 0.06],
        [rect.x1 + 0.06, panelTop + 0.12, rect.z1 + 0.06],
    );
};

/** The solid stretches of the edge wall at `side`: all of it, or what the doorway leaves either side. */
const wallElevations = (context: ChunkContext, side: Side): Elevation[] => {
    const { size, ceilingHeight } = context;
    const shape = context.info.edges[side].shape;
    const face: Face = { side, depth: 0 };
    if (shape.kind === 'wall') return [{ face, along: [0.4, size - 0.4], height: ceilingHeight }];
    if (shape.kind === 'open') return [];

    return (
        [
            [0.4, shape.start - 0.8],
            [shape.end + 0.8, size - 0.4],
        ] as Vec2[]
    )
        .filter(([from, to]) => to - from > 2)
        .map((along) => ({ face, along, height: ceilingHeight }));
};

/**
 * Blocks of the megacity standing along an edge that has no façade of its own, `depth` or so deep and
 * 20 to 38 m high, cut by a cross-street where the edge opens, and wherever a doorway is. Returns the
 * elevations they show to the street.
 */
const addBlockRow = (context: ChunkContext, side: Side, depth: number): Elevation[] => {
    const { size, random, ceilingHeight } = context;
    const shape = context.info.edges[side].shape;
    const gap: Vec2 =
        shape.kind === 'open'
            ? ((at) => [at, at + random.range(3.2, 4.2)] as Vec2)(random.range(2.5, size - 7))
            : shape.kind === 'wall'
              ? [0, 0]
              : [Math.max(0, shape.start - 0.6), Math.min(size, shape.end + 0.6)];
    const spans = (
        [
            [0, gap[0]],
            [gap[1], size],
        ] as Vec2[]
    ).filter(([from, to]) => to - from > 1.5);
    const found: Elevation[] = [];
    for (const [from, to] of spans) {
        const pieces = Math.max(1, Math.round((to - from) / 5.5));
        for (let piece = 0; piece < pieces; piece++) {
            const along: Vec2 = [from + ((to - from) * piece) / pieces, from + ((to - from) * (piece + 1)) / pieces];
            const reach = depth + random.range(-0.6, 0.9);
            const rect = bandRect(side, along, reach, size);
            if (!context.placement.claim(expandRect(rect, 0.05))) continue;

            const top = random.range(24, ceilingHeight);
            addMass(context, rect, top);
            context.addBoxCollider(rect);
            const face: Face = { side, depth: reach - wall };
            const lit = random.range(0.04, 0.16);
            addWindowRows(context, face, [along[0] + 0.5, along[1] - 0.5], { firstFloor: 4.8, top, lit });
            found.push({ face, along: [along[0] + 0.3, along[1] - 0.3], height: top });
        }
    }
    return found;
};

/** Blade signs up and down the elevations, at many heights, a few of them dying. */
const bladeSigns = (context: ChunkContext, elevations: Elevation[], count: number): void => {
    const { random } = context;
    const hung: { face: Face; along: number; heights: Vec2 }[] = [];
    for (let attempt = 0; attempt < count * 3 && hung.length < count; attempt++) {
        const elevation = random.pick(elevations);
        const [from, to] = elevation.along;
        const along = random.range(from + 0.4, to - 0.4);
        const length = random.range(2.4, 6.5);
        const lowest = elevation.base ?? 3.3;
        const bottom = random.range(lowest, Math.max(lowest + 0.1, Math.min(elevation.height - length - 1, 24)));
        const heights: Vec2 = [bottom, bottom + length];
        const clash = hung.some(
            (other) =>
                other.face.side === elevation.face.side &&
                other.face.depth === elevation.face.depth &&
                Math.abs(other.along - along) < 0.9 &&
                other.heights[0] < heights[1] + 0.4 &&
                heights[0] < other.heights[1] + 0.4,
        );
        if (clash || !isSolidAt(context, elevation.face.side, along, 0.4) || elevation.height < heights[1] + 0.5)
            continue;

        hung.push({ face: elevation.face, along, heights });
        const state = fixtureState(random, { flickering: 0.2, dead: 0.1 });
        addBladeSign(context, elevation.face, along, heights, undefined, state, hung.length <= 6 ? 24 : 0);
    }
};

/** Two or three big holographic adverts high on the elevations, in their own colours. */
const adverts = (context: ChunkContext, elevations: Elevation[], count: number): void => {
    const { random } = context;
    const colors = [...holoColors].sort(() => random.next() - 0.5);
    for (let index = 0; index < count; index++) {
        const elevation = random.pick(elevations);
        const [from, to] = elevation.along;
        if (to - from < 4.5 || elevation.height < 16) continue;

        const width = Math.min(to - from - 1.6, random.range(3.2, 5.4));
        const left = random.range(from + 0.8, to - 0.8 - width);
        const bottom = random.range(8, Math.min(elevation.height - 9, 18));
        const state = fixtureState(random, { flickering: 0.25, dead: 0.05 });
        addAdvert(
            context,
            elevation.face,
            [left, left + width],
            [bottom, bottom + random.range(4.5, 7.5)],
            colors[index % 3],
            state,
        );
    }
};

/** Air-conditioning boxes, pipes and drains stuck up the elevations. */
const services = (context: ChunkContext, elevations: Elevation[]): void => {
    const { random } = context;
    for (let unit = 0; unit < random.integer(3, 7); unit++) {
        const elevation = random.pick(elevations);
        const along = random.range(elevation.along[0] + 0.8, elevation.along[1] - 0.8);
        if (isSolidAt(context, elevation.face.side, along, 0.8))
            addAirConditioner(context, elevation.face, along, random.range(4, Math.min(20, elevation.height - 2)));
    }
    for (let riser = 0; riser < 2; riser++) {
        const elevation = random.pick(elevations);
        const along = random.range(elevation.along[0] + 0.5, elevation.along[1] - 1);
        if (isSolidAt(context, elevation.face.side, along, 0.8))
            addPipeRiser(context, elevation.face, along, random.range(8, elevation.height - 2));
    }
};

/** Something left on the wet paving, `reach` metres off `face`, unless that spot is taken. */
const litter = (context: ChunkContext, elevation: Elevation, reach: number): void => {
    const { random } = context;
    const along = random.range(elevation.along[0] + 0.8, elevation.along[1] - 0.8);
    const [x, , z] = wallFacePoint(elevation.face.side, along, 0, elevation.face.depth + reach);
    if (!isSolidAt(context, elevation.face.side, along, 1.2) || !context.placement.claim(rectAround([x, z], 0.8)))
        return;

    const placement = { position: [x, z] as Vec2, turns: randomTurns(random), pose: { yaw: random.range(-0.4, 0.4) } };
    const kind = random.weighted({ bin: 3, bags: 3, crates: 2, skip: 1 });
    if (kind === 'bin') addWheelieBin(context, placement);
    else if (kind === 'bags') addTrashBags(context, placement);
    else if (kind === 'crates') addCrateStack(context, placement);
    else addDumpster(context, placement);
};

/** A food stall with its back to one of the elevations, if a free stretch of paving turns up. */
const foodStall = (context: ChunkContext, elevations: Elevation[]): void => {
    const { random } = context;
    for (let attempt = 0; attempt < 8; attempt++) {
        const elevation = random.pick(elevations);
        const [from, to] = elevation.along;
        if (to - from < 4.4) continue;

        const along = random.range(from + 2.2, to - 2.2);
        const { side, depth } = elevation.face;
        const [x, , z] = wallFacePoint(side, along, 0, depth + 1.6);
        const alongX = side === 'n' || side === 's';
        const footprint = alongX ? rectAround([x, z], 2, 1.9) : rectAround([x, z], 1.9, 2);
        if (!isSolidAt(context, side, along, 2.2) || !context.placement.claim(footprint)) continue;

        const [nx, , nz] = wallFaceNormal(side);
        addFoodStall(context, { position: [x, z], turns: turnsToward([-nx, -nz]) }, random.integer(2, 4));
        return;
    }
};

/** Vents breathing steam and puddles mirroring the signs, scattered over the free paving. */
const wetStreet = (context: ChunkContext, vents: number, puddles: number): void => {
    const { random, size } = context;
    for (let vent = 0; vent < vents; vent++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (context.placement.claim(rectAround(position, 0.9))) addSteamVent(context, position);
    }
    for (let puddle = 0; puddle < puddles; puddle++)
        addPuddle(context, [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)], random.range(0.5, 1.4));
};

/** Everything that spans the street far overhead: a walkway, cables, now and then a second bridge. */
const overhead = (context: ChunkContext, frame: AxisFrame, bridges: number): void => {
    const { random, size } = context;
    const across = frame.axis === 'x' ? 'z' : 'x';
    for (let bridge = 0; bridge < bridges; bridge++)
        addSkyBridge(context, across, random.range(3, size - 3), random.range(16, 30));
    addOverheadCables(context, across, random.integer(4, 7), [9, 30]);
};

/**
 * A street between blocks that go up out of sight: façades close on both sides, every one hung with vertical
 * neon at all heights and one or two enormous adverts, a food stall under its awning with stools to sit on,
 * steam from the vents, puddles mirroring all of it, and walkways and cables crossing far overhead.
 */
const neonCanyon: Archetype = {
    zone: 'megablock',
    label: 'Neon canyon',
    weight: 5,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const elevations: Elevation[] = [];
        for (const side of frame.acrossSides) {
            if (context.info.edges[side].shape.kind === 'wall') elevations.push(...wallElevations(context, side));
            else elevations.push(...addBlockRow(context, side, random.range(3.6, 4.6)));
        }
        for (const side of frame.startSide === 'w' ? (['w', 'e'] as const) : (['n', 's'] as const))
            elevations.push(...wallElevations(context, side));
        if (!elevations.length) {
            const side = random.pick(sides);
            elevations.push({ face: { side, depth: 0 }, along: [0.4, size - 0.4], height: context.ceilingHeight });
        }
        bladeSigns(context, elevations, random.integer(7, 11));
        adverts(context, elevations, random.integer(1, 3));
        services(context, elevations);
        foodStall(context, elevations);
        for (let item = 0; item < random.integer(2, 4); item++) litter(context, random.pick(elevations), 1.8);
        wetStreet(context, random.integer(1, 3), random.integer(5, 8));
        overhead(context, frame, random.chance(0.7) ? 1 : 2);
    },
};

/** A pier: one of the massive buttresses at the corner of a plaza, rising the full height of the block. */
const addPier = (context: ChunkContext, corner: Vec2, reach: number): Elevation[] | null => {
    const { size, ceilingHeight, random } = context;
    const [fx, fz] = corner;
    const rect = rectOf(fx ? size - reach : 0, fz ? size - reach : 0, fx ? size : reach, fz ? size : reach);
    if (!context.placement.claim(expandRect(rect, 0.05))) return null;

    addMass(context, rect, ceilingHeight);
    context.addBoxCollider(rect);
    // Their faces: the two that look into the plaza.
    const xSide: Side = fx ? 'e' : 'w';
    const zSide: Side = fz ? 's' : 'n';
    const faces: Elevation[] = [
        {
            face: { side: xSide, depth: reach - wall },
            along: fz ? [size - reach + 0.4, size - 0.4] : [0.4, reach - 0.4],
            height: ceilingHeight,
        },
        {
            face: { side: zSide, depth: reach - wall },
            along: fx ? [size - reach + 0.4, size - 0.4] : [0.4, reach - 0.4],
            height: ceilingHeight,
        },
    ];
    for (const { face, along } of faces) {
        for (let rib = 0; rib < 3; rib++) {
            const at = along[0] + ((rib + 0.5) / 3) * (along[1] - along[0]);
            faceBox(context, 'concrete', face, [at - 0.12, at + 0.12], [0, ceilingHeight], [0, 0.32], [face.side]);
        }
        faceBox(context, 'blockPanel', face, along, [0, 0.9], [0, 0.18], [face.side]);
    }
    if (random.chance(0.7)) addPipeRiser(context, faces[0].face, (faces[0].along[0] + faces[0].along[1]) / 2, 20);
    return faces;
};

/** A tree long dead, bare to its twigs, standing where a fountain once played. */
const deadTree = (context: ChunkContext, center: Vec2, height: number): void => {
    const { mesh, random } = context;
    const [x, z] = center;
    const top: Vec3 = [x + random.range(-0.2, 0.2), height, z + random.range(-0.2, 0.2)];
    mesh.taperedTube('deadWood', [x, 0.1, z], top, [0.2, 0.09], 8);
    const limbs = random.integer(5, 7);
    for (let limb = 0; limb < limbs; limb++) {
        const angle = random.range(0, Math.PI * 2) + limb * 2.4;
        const start = random.range(0.55, 0.95);
        const base: Vec3 = [x + (top[0] - x) * start, 0.1 + (height - 0.1) * start, z + (top[2] - z) * start];
        const reach = random.range(0.9, 1.9);
        const tip: Vec3 = [
            base[0] + Math.cos(angle) * reach,
            base[1] + random.range(0.4, 1.3),
            base[2] + Math.sin(angle) * reach,
        ];
        mesh.taperedTube('deadWood', base, tip, [0.07, 0.025], 6);
        for (let twig = 0; twig < 2; twig++) {
            const t = random.range(0.5, 0.9);
            const from: Vec3 = [
                base[0] + (tip[0] - base[0]) * t,
                base[1] + (tip[1] - base[1]) * t,
                base[2] + (tip[2] - base[2]) * t,
            ];
            const spread = random.range(0, Math.PI * 2);
            mesh.taperedTube(
                'deadWood',
                from,
                [from[0] + Math.cos(spread) * 0.6, from[1] + random.range(0.3, 0.8), from[2] + Math.sin(spread) * 0.6],
                [0.025, 0.008],
                4,
            );
        }
    }
};

/** A drained fountain: a low round rim, a dry basin of stained concrete, a dead tree in the middle. */
const dryFountain = (context: ChunkContext, center: Vec2, radius: number): void => {
    const { mesh } = context;
    mesh.ring('concrete', center, radius, [0, 0.6], 'outward');
    mesh.ring('grimeConcrete', center, radius - 0.45, [0.08, 0.6], 'inward');
    mesh.disc('concrete', center, [radius - 0.45, radius], 0.6);
    mesh.disc('grimeConcrete', center, [0, radius - 0.45], 0.08);
    mesh.cylinder('concrete', center, 0.5, [0.08, 0.5], { segments: 12 });
    context.addCircleCollider(center, radius, { top: 0.7 });
    deadTree(context, center, context.random.range(3.2, 4.4));
    mesh.disc('roadPaint', center, [radius + 1.6, radius + 1.72], 0.004);
};

/** A drained fountain with benches round it facing in, at the middle of the plaza if room can be found. */
const plazaCentre = (context: ChunkContext): void => {
    const { random, size } = context;
    const center: Vec2 = [size / 2 + random.range(-1.2, 1.2), size / 2 + random.range(-1.2, 1.2)];
    if (!context.placement.claim(rectAround(center, 3.1))) return;

    dryFountain(context, center, 2.6);
    const benches = random.integer(2, 4);
    const start = random.range(0, Math.PI * 2);
    for (let index = 0; index < benches; index++) {
        const angle = start + (index / benches) * Math.PI * 2 + random.range(-0.2, 0.2);
        const position: Vec2 = [center[0] + Math.cos(angle) * 4.2, center[1] + Math.sin(angle) * 4.2];
        if (position[0] < 1.4 || position[0] > size - 1.4 || position[1] < 1.4 || position[1] > size - 1.4) continue;
        if (!context.placement.claim(rectAround(position, 1.1))) continue;

        addBench(context, { position, turns: turnsToward([center[0] - position[0], center[1] - position[1]]) }, 2);
    }
};

/** Light columns and street lamps standing about the plaza, the lamps often failing. */
const plazaFixtures = (context: ChunkContext): void => {
    const { random, size } = context;
    for (let column = 0; column < 2; column++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (context.placement.claim(rectAround(position, 1)))
            addLightColumn(context, position, random.pick(holoColors));
    }
    for (let lamp = 0; lamp < 2; lamp++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (context.placement.claim(rectAround(position, 0.8)))
            addStreetLamp(
                context,
                { position, turns: randomTurns(random) },
                { state: fixtureState(random, { flickering: 0.3, dead: 0.2 }) },
            );
    }
};

/**
 * The foot of the blocks where they step back to leave a square: buttress piers several metres through
 * soaring from the corners, one wearing an advert that fills most of its face, a drained fountain with a dead
 * tree at its heart, benches round it facing the rain, and light columns glowing over the wet stone.
 */
const blockPlaza: Archetype = {
    zone: 'megablock',
    label: 'Block plaza',
    weight: 2.5,
    build: (context) => {
        const { random, size } = context;
        const corners: Vec2[] = [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
        ].sort(() => random.next() - 0.5) as Vec2[];
        const elevations: Elevation[] = [];
        let piers = 0;
        for (const corner of corners) {
            if (piers >= random.integer(2, 3)) break;

            const faces = addPier(context, corner, random.range(4.4, 5.8));
            if (!faces) continue;

            piers++;
            elevations.push(...faces);
        }
        for (const side of sides) elevations.push(...wallElevations(context, side));
        if (!elevations.length)
            elevations.push({ face: { side: 'n', depth: 0 }, along: [0.4, size - 0.4], height: context.ceilingHeight });
        const screen = random.pick(elevations.filter((elevation) => elevation.along[1] - elevation.along[0] > 4.2));
        if (screen) {
            const [from, to] = screen.along;
            const bottom = random.range(5, 8);
            addAdvert(
                context,
                screen.face,
                [from + 0.3, to - 0.3],
                [bottom, bottom + random.range(9, 13)],
                random.pick(holoColors),
                'lit',
            );
        }
        bladeSigns(context, elevations, random.integer(4, 7));
        adverts(context, elevations, 1);
        services(context, elevations);
        plazaCentre(context);
        plazaFixtures(context);
        if (random.chance(0.4)) foodStall(context, elevations);
        for (let item = 0; item < 2; item++) litter(context, random.pick(elevations), 1.8);
        wetStreet(context, 1, random.integer(6, 9));
        overhead(context, axisFrame(random.chance(0.5) ? 'x' : 'z'), random.chance(0.5) ? 1 : 0);
    },
};

/** A kiosk with its shutter down: a steel box on the paving, its roll-up front ribbed, a dead lamp over it. */
const shutteredKiosk = (context: ChunkContext, rect: Rect, frame: AxisFrame, lit: boolean): void => {
    const { mesh, random } = context;
    const height = 2.6;
    mesh.box('metalPaint', [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    mesh.box('metalDark', [rect.x0 - 0.08, height, rect.z0 - 0.08], [rect.x1 + 0.08, height + 0.12, rect.z1 + 0.08]);
    context.addBoxCollider(rect);
    const faceAcross = frame.axis === 'x' ? 1 : 0;
    const front = faceAcross === 1 ? rect.z1 : rect.x1;
    const ribs = 9;
    for (let rib = 0; rib < ribs; rib++) {
        const y = 0.2 + (rib / ribs) * (random.range(0.55, 0.95) * (height - 0.3));
        const [a, b]: [Vec3, Vec3] =
            faceAcross === 1
                ? [
                      [rect.x0 + 0.15, y, front],
                      [rect.x1 - 0.15, y + 0.05, front + 0.03],
                  ]
                : [
                      [front, y, rect.z0 + 0.15],
                      [front + 0.03, y + 0.05, rect.z1 - 0.15],
                  ];
        mesh.box('metalDark', a, b);
    }
    if (lit) {
        const [x, z] = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
        const out: Vec3 = faceAcross === 1 ? [x, 1.5, front + 0.5] : [front + 0.5, 1.5, z];
        context.addLight(out, { color: 0xff9ad8, candela: 6, behavior: behaviorOf('flickering') });
        mesh.box(
            'neonPink',
            faceAcross === 1 ? [x - 0.6, 2.0, front] : [front, 2.0, z - 0.6],
            faceAcross === 1 ? [x + 0.6, 2.06, front + 0.04] : [front + 0.04, 2.06, z + 0.6],
        );
    }
};

/** Where the roofed arcade of an underpass lies: along `frame`, `reach` deep from the edge at `near`, towards `sign`. */
type Arcade = { frame: AxisFrame; reach: number; roofHeight: number; near: number; sign: 1 | -1 };

/** Pillars as wide as rooms holding up the block, in two rows, the way between them left free. */
const arcadePillars = (context: ChunkContext, { frame, reach, roofHeight, near, sign }: Arcade): void => {
    const pillarRows = [near + sign * (reach - 1.1), near + sign * reach * 0.42];
    for (const across of pillarRows) {
        for (const along of [2.4, 8, 13.6]) {
            const rect = frame.rect(
                [along - 0.85, along + 0.85],
                [across - 0.85, across + 0.85].sort((p, q) => p - q) as Vec2,
            );
            if (!context.placement.claim(expandRect(rect, 0.1))) continue;

            context.mesh.box('blockPanel', [rect.x0, 0, rect.z0], [rect.x1, 1.4, rect.z1], ['top', 'bottom']);
            context.mesh.box(
                'blockConcrete',
                [rect.x0 + 0.05, 1.4, rect.z0 + 0.05],
                [rect.x1 - 0.05, roofHeight, rect.z1 - 0.05],
                ['bottom', 'top'],
            );
            context.mesh.box(
                'concrete',
                [rect.x0 - 0.1, 1.4, rect.z0 - 0.1],
                [rect.x1 + 0.1, 1.55, rect.z1 + 0.1],
                ['bottom'],
            );
            context.addBoxCollider(rect);
        }
    }
};

/** Kiosks on the paving between the pillars, the way through left wide between them. */
const arcadeKiosks = (context: ChunkContext, { frame, reach, near, sign }: Arcade): void => {
    const { random } = context;
    const middle = near + sign * reach * 0.7;
    let kiosks = 0;
    for (const along of random.chance(0.5) ? [4.8, 11.2] : [5.5, 10.5]) {
        if (kiosks >= 2) break;

        const rect = frame.rect([along - 1.4, along + 1.4], [middle - 0.9, middle + 0.9].sort((p, q) => p - q) as Vec2);
        if (!context.placement.claim(expandRect(rect, 0.7))) continue;

        shutteredKiosk(context, rect, frame, kiosks === 0 && random.chance(0.6));
        kiosks++;
    }
};

/** Tube lights under the roof, some stuttering, some dead. */
const arcadeTubes = (context: ChunkContext, { frame, reach, roofHeight, near, sign }: Arcade): void => {
    const { random } = context;
    for (const across of [near + sign * 2.6, near + sign * (reach - 2.2)]) {
        for (const along of [3.2, 8, 12.8]) {
            const state = fixtureState(random, { flickering: 0.35, dead: 0.25 });
            const [x, z] = frame.point(along, across);
            const horizontal = frame.axis === 'x';
            const [halfX, halfZ] = horizontal ? [0.6, 0.05] : [0.05, 0.6];
            const from: Vec3 = [x - halfX, roofHeight - 0.2, z - halfZ];
            const to: Vec3 = [x + halfX, roofHeight - 0.14, z + halfZ];
            if (state === 'dead') context.mesh.box('metalPaint', from, to);
            else {
                const behavior = behaviorOf(state);
                context.mesh.box({ material: 'tube', animation: behavior }, from, to);
                context.addLight([x, roofHeight - 0.5, z], { color: 0xdcf4ff, candela: 11, behavior });
            }
        }
    }
};

/**
 * Half the street swallowed by the underside of a block, standing on pillars as wide as rooms: a dark covered
 * arcade beneath it, shuttered kiosks on the paving between the piers and tube lights stuttering overhead,
 * the rest of the chunk open to the rain, with the block's lit windows climbing away over it.
 */
const blockUnderpass: Archetype = {
    zone: 'megablock',
    label: 'Block underpass',
    weight: 2,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const roofSide = random.pick(frame.acrossSides);
        const reach = random.range(8, 9.4);
        const roofHeight = random.range(6, 9);
        const roofRect = bandRect(roofSide, [0, size], reach, size);
        const front: Face = { side: roofSide, depth: reach - wall };
        // The block above the arcade, climbing out of sight over its underside.
        context.mesh.box(
            'blockConcrete',
            [roofRect.x0, roofHeight, roofRect.z0],
            [roofRect.x1, ceilingHeight, roofRect.z1],
            ['top', 'bottom'],
        );
        context.mesh.level('blockConcrete', roofRect, roofHeight, 'down');
        const alongSpan: Vec2 = [0.4, size - 0.4];
        addWindowRows(context, front, alongSpan, {
            firstFloor: roofHeight + 1.6,
            top: ceilingHeight - 1,
            lit: random.range(0.05, 0.15),
        });
        const lip = roofHeight - 0.2;
        const [a, b] = [
            wallFacePoint(roofSide, 0.6, lip, reach - wall - 0.15),
            wallFacePoint(roofSide, size - 0.6, lip, reach - wall - 0.15),
        ];
        addNeonTube(
            context,
            [a, b],
            {
                material: random.pick(['neonCyan', 'neonPink', 'neonAmber'] as const),
                candela: 18,
                behavior: { kind: 'buzz' },
            },
            [0, -0.5, 0],
        );
        // Joists under the slab, across the way the arcade runs.
        for (let joist = 2; joist < size; joist += 4) {
            const rect = frame.rect(
                [joist - 0.3, joist + 0.3],
                roofSide === frame.acrossSides[0] ? [0, reach] : [size - reach, size],
            );
            context.mesh.box(
                'blockConcrete',
                [rect.x0, roofHeight - 0.5, rect.z0],
                [rect.x1, roofHeight, rect.z1],
                ['top'],
            );
        }
        const near = roofSide === frame.acrossSides[0] ? 0 : size;
        const sign = roofSide === frame.acrossSides[0] ? (1 as const) : (-1 as const);
        const arcade: Arcade = { frame, reach, roofHeight, near, sign };
        arcadePillars(context, arcade);
        arcadeKiosks(context, arcade);
        arcadeTubes(context, arcade);
        const elevations = wallElevations(
            context,
            roofSide === frame.acrossSides[0] ? frame.acrossSides[1] : frame.acrossSides[0],
        );
        for (const side of [frame.startSide, frame.endSide]) elevations.push(...wallElevations(context, side));
        if (elevations.length) {
            bladeSigns(context, elevations, 4);
            services(context, elevations);
        }
        bladeSigns(
            context,
            [{ face: front, along: alongSpan, height: ceilingHeight, base: roofHeight + 1 }],
            random.integer(2, 4),
        );
        if (random.chance(0.5)) {
            const position = frame.point(random.range(3, 13), near + sign * (reach + 1.8));
            if (context.placement.claim(rectAround(position, 0.8)))
                addVendingMachine(context, { position, turns: frame.facingAcross(sign > 0 ? -1 : 1) });
        }
        wetStreet(context, 1, random.integer(4, 7));
        addOverheadCables(context, frame.axis, 3, [roofHeight + 3, 28]);
    },
};

export const megablockArchetypes = { neonCanyon, blockPlaza, blockUnderpass } satisfies Record<string, Archetype>;
