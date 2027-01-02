import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addFall, addFoam } from '../../construction/elements/fallingWater';
import { addGlow, behaviorOf, glowColorOf } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addCrateStack, addVendingMachine } from '../../construction/props/cityProps';
import {
    addOverheadCables,
    addSkyBridge,
    addSteamVent,
    type Face,
    faceBox,
    facePoint,
    faceQuad,
} from '../../construction/props/sprawlProps';
import { addBicycle, addGlyphSign, addScooter } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { outsideOf } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround, rectBetween, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { inwardOf, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addBlockRow,
    adverts,
    bandRect,
    bladeSigns,
    type Elevation,
    services,
    shopsAlong,
    streetBoards,
    takeSpot,
    wall,
    wallElevations,
    wetStreet,
} from './megablockKit';
import { rectFaces } from './megastructureFacades';
import { windowFace } from './megastructureParts';
import { axisFrame, fixtureState, mouthAcross, preferredAxis, turnsToward } from './recipes';

/**
 * Where the neon rain and the megastructure meet, and what each has of the other: a street at the foot of the structure, a market under its
 * beams, and a hall of the structure that pours its water out.
 */

/** The ribs at the foot of the structure, in metres: how far apart, how wide, how far out the foot of one stands, and how high up it has come in to its crown. */
const rake = { pitch: 3.9, wide: 1.3, foot: 3.5, crown: 1, knee: 19 } as const;
/** How deep the structure's own wall is behind them, and how high the way through it is cut. */
const rankWall = { depth: 1.1, gate: 6.4 } as const;

/** A rib raking up `face` over `along`, out at its foot and coming in as it climbs, then on up to `top`. */
const rakedRib = (context: ChunkContext, face: Face, [from, to]: Vec2, top: number): void => {
    const { mesh } = context;
    const profile: Vec2[] = [
        [rake.foot, 0],
        [rake.foot, 1.6],
        [rake.crown, rake.knee],
        [rake.crown, top],
    ];
    const [alongX, alongZ] = [face.side === 'n' || face.side === 's', face.side === 'w' || face.side === 'e'];
    const [inX, inZ] = inwardOf[face.side];
    for (let piece = 0; piece + 1 < profile.length; piece++) {
        const [[outLow, low], [outHigh, high]] = [profile[piece], profile[piece + 1]];
        const slope = Math.hypot(high - low, outLow - outHigh);
        const [out, up] = [(high - low) / slope, (outLow - outHigh) / slope];
        mesh.quad(
            'megaConcrete',
            [
                facePoint(face, from, low, outLow),
                facePoint(face, to, low, outLow),
                facePoint(face, to, high, outHigh),
                facePoint(face, from, high, outHigh),
            ],
            [inX * out, up, inZ * out],
        );
        for (const [at, way] of [
            [from, -1],
            [to, 1],
        ] as const)
            mesh.quad(
                'megaConcrete',
                [
                    facePoint(face, at, low, 0),
                    facePoint(face, at, low, outLow),
                    facePoint(face, at, high, outHigh),
                    facePoint(face, at, high, 0),
                ],
                [alongX ? way : 0, 0, alongZ ? way : 0],
            );
    }
};

/** A number as tall as a house in no numerals anyone knows, painted on `face` in `width` by `height` from `foot` up, worn through in places. */
const paintedNumber = (context: ChunkContext, face: Face, [left, foot]: Vec2, [width, height]: Vec2): void => {
    const { random } = context;
    const stroke = width * 0.24;
    const bar = (along: Vec2, heights: Vec2) => {
        // Put on with a roller, in lengths, and a length has come away here and there.
        const pieces = 3;
        for (let piece = 0; piece < pieces; piece++) {
            if (random.chance(0.12)) continue;

            const isWide = along[1] - along[0] > heights[1] - heights[0];
            const part = ([a, b]: Vec2): Vec2 => [lerp(a, b, piece / pieces), lerp(a, b, (piece + 1) / pieces)];
            faceQuad(context, 'roadPaint', face, isWide ? part(along) : along, isWide ? heights : part(heights), 0.02);
        }
    };
    const levels = [0, 0.5, 1].map((level) => foot + level * (height - stroke));
    for (const level of levels) if (random.chance(0.72)) bar([left, left + width], [level, level + stroke]);
    for (const at of [left, left + width - stroke])
        for (const half of [0, 1])
            if (random.chance(0.66)) bar([at, at + stroke], [levels[half] + stroke, levels[half + 1]]);
};

/** The stripes painted over a number, slanting, as round anything that must be kept clear. */
const warningStripes = (context: ChunkContext, face: Face, [from, to]: Vec2, [bottom, top]: Vec2): void => {
    const { mesh } = context;
    const lean = (top - bottom) * 0.6;
    for (let at = from; at + 0.5 + lean < to; at += 1.05)
        mesh.quad(
            'roadPaint',
            [
                facePoint(face, at, bottom, 0.02),
                facePoint(face, at + 0.5, bottom, 0.02),
                facePoint(face, at + 0.5 + lean, top, 0.02),
                facePoint(face, at + lean, top, 0.02),
            ],
            [inwardOf[face.side][0], 0, inwardOf[face.side][1]],
        );
};

/** The way over an edge that something built along it must leave free, or nothing where the edge is a wall. */
const wayOver = (context: ChunkContext, side: Side): Vec2 | undefined => {
    const shape = context.info.edges[side].shape;
    if (shape.kind === 'open') return mouthAcross(context, side);

    const span = openSpanOf(shape);
    return span ? [Math.max(0, span[0] - 0.4), Math.min(context.size, span[1] + 0.4)] : undefined;
};

/**
 * The foot of the structure along the edge at `side`: a wall going up out of sight, ribs raking up it one after another, and in the deep slots between
 * them lamps let into the ground, whose light goes up the concrete. Where there is a way on it goes through the wall itself.
 */
const footOfStructure = (context: ChunkContext, side: Side): void => {
    const { size, ceilingHeight, random, mesh } = context;
    context.builtOver.add(side);
    const way = wayOver(context, side);
    const back: Face = { side, depth: rankWall.depth - wall };
    const spans = outsideOf([0, size], way ? [way] : []);
    const raise = (along: Vec2, [bottom, top]: Vec2): Rect => {
        const rect = bandRect(side, along, rankWall.depth, size);
        mesh.box('megaPanel', [rect.x0, bottom, rect.z0], [rect.x1, Math.min(top, rankWall.gate), rect.z1], ['top']);
        mesh.box('megaConcrete', [rect.x0, Math.max(bottom, rankWall.gate), rect.z0], [rect.x1, top, rect.z1], ['top']);
        return rect;
    };
    for (const span of spans) {
        const rect = raise(span, [0, ceilingHeight]);
        context.placement.claim(rect, { borderMargin: 0, ignoreOpenEdges: true });
        context.addBoxCollider(rect);
    }
    if (way) {
        const rect = bandRect(side, way, rankWall.depth, size);
        mesh.box('megaConcrete', [rect.x0, rankWall.gate, rect.z0], [rect.x1, ceilingHeight, rect.z1], ['top']);
        faceBox(
            context,
            'lightSeam',
            back,
            [way[0] + 0.2, way[1] - 0.2],
            [rankWall.gate - 0.06, rankWall.gate],
            [-0.5, -0.4],
        );
    }

    let lamps = 0;
    for (const [from, to] of spans) {
        const bays = Math.floor((to - from) / rake.pitch);
        const pitch = (to - from) / Math.max(bays, 1);
        for (let bay = 0; bay < bays; bay++) {
            const middle = from + pitch * (bay + 0.5);
            const rib: Vec2 = [middle - rake.wide / 2, middle + rake.wide / 2];
            const [near, far] = [facePoint(back, rib[0], 0, 0.02), facePoint(back, rib[1], 0, rake.foot)];
            const foot = rectBetween([near[0], near[2]], [far[0], far[2]]);
            if (!context.placement.claim(foot, { borderMargin: 0, ignoreOpenEdges: true })) continue;

            rakedRib(context, back, rib, ceilingHeight);
            context.addBoxCollider(foot);
            faceBox(
                context,
                'lightSeam',
                back,
                [middle - 0.05, middle + 0.05],
                [1.8, 1.8 + random.range(2, 5)],
                [rake.foot - 0.35, rake.foot - 0.28],
            );
        }
        for (let slot = 0; slot <= bays; slot++) {
            const at = Math.min(to - 0.5, Math.max(from + 0.5, from + pitch * slot));
            const behavior = behaviorOf(random.chance(0.12) ? 'flickering' : 'lit');
            const [x, , z] = facePoint(back, at, 0, 0.5);
            if (lamps < 3)
                context.addFloodlight([x, 0.3, z], facePoint(back, at, 16, 0), {
                    spread: 0.3,
                    color: glowColorOf('coldLight'),
                    candela: 90,
                    behavior,
                });
            addGlow(
                context,
                'coldLight',
                { behavior, lightPosition: [x, 0.5, z], candela: lamps++ < 4 ? 5 : 0 },
                (glow) => mesh.box(glow, facePoint(back, at - 0.35, 0.02, 0.2), facePoint(back, at + 0.35, 0.08, 0.7)),
            );
        }
    }
    numberOver(context, side, back);
};

/** The number of this stretch of the structure, on a plate standing out between its ribs, under slits with somebody still behind a few. */
const numberOver = (context: ChunkContext, side: Side, back: Face): void => {
    const { size, random } = context;
    const middle = random.range(5.5, size - 5.5);
    const plate: Vec2 = [middle - 3.4, middle + 3.4];
    const out = rake.crown + 0.5;
    const [foot, top] = [random.range(12, 14), random.range(21, 23)];
    faceBox(context, 'megaPanel', back, plate, [foot, top], [0, out], [side]);
    const front: Face = { side, depth: back.depth + out };
    warningStripes(context, front, [plate[0] + 0.4, plate[1] - 0.2], [top - 1.5, top - 0.5]);
    paintedNumber(context, front, [plate[0] + 0.7, foot + 0.8], [2.3, top - foot - 3.2]);
    paintedNumber(context, front, [plate[0] + 3.7, foot + 0.8], [2.3, top - foot - 3.2]);
    faceBox(context, 'lightSeam', back, [plate[0] + 0.3, plate[1] - 0.3], [foot - 0.07, foot], [out - 0.3, out - 0.2]);
    for (let row = 0; row < 3; row++) {
        const y = top + 2.4 + row * 3.4;
        faceBox(context, 'megaConcrete', back, [0.3, size - 0.3], [y - 0.3, y], [0, rake.crown + 0.35], [side]);
        for (let along = 0.8; along < size - 1.6; along += 1.5)
            faceQuad(
                context,
                random.chance(0.16) ? 'veiledPale' : 'darkWindow',
                back,
                [along, along + 0.9],
                [y + 0.5, y + 1.5],
                0.03,
            );
    }
};

/** Blocks of the neon rain along the edge at `side` in place of the front it would have, so that whatever is hung on them hangs where it shows. */
const ownBlocks = (context: ChunkContext, side: Side): Elevation[] => {
    context.builtOver.add(side);
    return addBlockRow(context, side, context.random.range(3.2, 4));
};

/**
 * A street along the foot of the megastructure: on one hand the neon rain, its shops and its signs, and on the other one wall with no top,
 * ribs raking up it with cold light standing in the slots between them, a number as tall as a house, and nobody's name.
 */
const buttressStreet: Archetype = {
    zone: 'megablock',
    label: 'Street at the foot of the structure',
    weight: 2.6,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const [one, other] = random.shuffle([...frame.acrossSides]);
        // It has its back to a wall where there is one.
        const isOther = context.edgeKind(one) !== 'wall' && context.edgeKind(other) === 'wall';
        const [structure, city] = isOther ? [other, one] : [one, other];
        footOfStructure(context, structure);
        const elevations = ownBlocks(context, city);
        for (const side of [frame.startSide, frame.endSide]) elevations.push(...wallElevations(context, side));
        if (elevations.length) {
            bladeSigns(context, elevations, random.integer(4, 6));
            streetBoards(context, elevations, random.integer(3, 5));
            adverts(context, elevations, 1);
            services(context, elevations);
        }
        addSkyBridge(context, frame.axis === 'x' ? 'z' : 'x', random.range(4, size - 4), random.range(15, 24));
        addOverheadCables(context, frame.axis === 'x' ? 'z' : 'x', random.integer(3, 5), [9, 26]);
        wetStreet(context, 1, random.integer(5, 8));
    },
};

/** The awnings of the market, in metres: where they leave the wall, where their edge hangs, and how far out. */
const awningAt = { high: 4.35, low: 3.5, out: 2.1, bay: 1.5 } as const;

/** Cloth stretched on a lattice of thin rods out over a front, with lanterns strung under its edge. */
const latticeAwning = (context: ChunkContext, face: Face, [from, to]: Vec2): void => {
    const { random, mesh } = context;
    const cloth = random.pick(['plasticYellow', 'plasticRed', 'metalPaint', 'darkPaint'] as const);
    const { high, low, out, bay } = awningAt;
    const slope = Math.hypot(out, high - low);
    const [inX, inZ] = inwardOf[face.side];
    const [outward, up] = [(high - low) / slope, out / slope];
    const corners = [
        facePoint(face, from, high, 0.06),
        facePoint(face, to, high, 0.06),
        facePoint(face, to, low, out),
        facePoint(face, from, low, out),
    ] as [Vec3, Vec3, Vec3, Vec3];
    mesh.quad(cloth, corners, [inX * outward, up, inZ * outward]);
    mesh.quad(cloth, corners, [-inX * outward, -up, -inZ * outward]);
    const bays = Math.max(1, Math.round((to - from) / bay));
    for (let rod = 0; rod <= bays; rod++) {
        const at = lerp(from, to, rod / bays);
        const foot = facePoint(face, at, low - 0.5, 0.04);
        mesh.tube('metalDark', facePoint(face, at, high, 0.06), facePoint(face, at, low, out), 0.022, 4);
        mesh.tube('metalDark', foot, facePoint(face, at, low, out), 0.022, 4);
        // The struts between the two, this way and that.
        for (const share of [0.33, 0.66]) {
            const top = facePoint(face, at, lerp(high, low, share), lerp(0.06, out, share));
            const under = facePoint(face, at, lerp(low - 0.5, low, share), lerp(0.04, out, share));
            mesh.tube('metalDark', top, under, 0.014, 3);
        }
    }
    for (const [height, off] of [
        [low, out],
        [low - 0.25, out / 2],
    ])
        mesh.tube('metalDark', facePoint(face, from, height, off), facePoint(face, to, height, off), 0.02, 4);
};

/** Paper lanterns along the edge of an awning, the same lantern over and over, one or two of them out. */
const lanternsUnder = (context: ChunkContext, face: Face, [from, to]: Vec2): void => {
    const { random, mesh } = context;
    const count = Math.max(2, Math.round((to - from) / 0.95));
    for (let lantern = 0; lantern < count; lantern++) {
        const at = lerp(from, to, (lantern + 0.5) / count);
        const [x, y, z] = facePoint(face, at, awningAt.low - 0.34, awningAt.out - 0.02);
        const state = fixtureState(random, { flickering: 0.1, dead: 0.1 });
        for (const end of [-0.25, 0.25]) mesh.cylinder('darkPaint', [x, z], 0.085, [y + end - 0.02, y + end + 0.02]);
        const paper = (material: Parameters<typeof mesh.ellipsoid>[0]) =>
            mesh.ellipsoid(material, [x, y, z], [0.19, 0.25, 0.19]);
        if (state === 'dead') {
            paper('screen');
            continue;
        }
        const isLamp = lantern % 3 === 1 && context.lights.length < 11;
        addGlow(
            context,
            'paperLantern',
            { behavior: behaviorOf(state), ...(isLamp && { lightPosition: [x, y - 0.35, z] as Vec3, candela: 11 }) },
            paper,
        );
    }
};

/** What is left standing before the shops. */
const marketThings = {
    crates: (context, placement) => addCrateStack(context, placement),
    bicycle: (context, placement) => addBicycle(context, placement),
    scooter: (context, placement) => addScooter(context, placement),
    sign: (context, placement) => addGlyphSign(context, placement),
    vending: (context, placement) =>
        addVendingMachine(context, placement, context.random.pick(['plasticRed', 'metalPaint'] as const)),
} as const satisfies Record<string, (context: ChunkContext, placement: PropPlacement) => void>;

/** Things put down along the fronts, backs to them, and only as far out as the awnings reach. */
const putDownAlong = (context: ChunkContext, elevations: readonly Elevation[], count: number): void => {
    const { random } = context;
    if (!elevations.length) return;

    for (let attempt = 0, placed = 0; attempt < count * 4 && placed < count; attempt++) {
        const { face, along } = random.pick(elevations);
        if (along[1] - along[0] < 2) continue;

        const [x, , z] = facePoint(face, random.range(along[0] + 0.9, along[1] - 0.9), 0, 0.75);
        if (!context.placement.claim(rectAround([x, z], 0.75))) continue;

        placed++;
        const kind = random.weighted({ crates: 4, bicycle: 2, scooter: 1.5, sign: 1.5, vending: 1.2 });
        marketThings[kind](context, { position: [x, z], turns: turnsToward(inwardOf[face.side]) });
    }
};

/** The beams of the structure going over the market, from one side out of sight to the other, each with a dark belly and a slot of light in it. */
const beamsOver = (context: ChunkContext, axis: 'x' | 'z'): void => {
    const { size, random, mesh } = context;
    const [deep, half] = [random.range(2, 2.8), random.range(0.9, 1.3)];
    const foot = random.range(8.2, 9.6);
    for (const at of [3.2, 8, 12.8]) {
        const rect = axis === 'x' ? rectOf(0, at - half, size, at + half) : rectOf(at - half, 0, at + half, size);
        mesh.box('megaConcrete', [rect.x0, foot, rect.z0], [rect.x1, foot + deep, rect.z1]);
        const slot =
            axis === 'x'
                ? rectOf(0.4, at - 0.06, size - 0.4, at + 0.06)
                : rectOf(at - 0.06, 0.4, at + 0.06, size - 0.4);
        mesh.box('veiledWarm', [slot.x0, foot - 0.03, slot.z0], [slot.x1, foot, slot.z1], ['top']);
    }
};

/**
 * A market under the beams of the megastructure: shops down both sides, yellow lanterns under awnings on lattices of rod, crates and bicycles
 * left as though for a minute, wires from one side to the other, and wet stone that has all of it again upside down.
 */
const lanternMarket: Archetype = {
    zone: 'megablock',
    label: 'Lantern market',
    weight: 3,
    build: (context) => {
        const { random } = context;
        const frame = axisFrame(preferredAxis(context));
        const fronts = frame.acrossSides
            .flatMap((side) => ownBlocks(context, side))
            .filter(({ along }) => along[1] - along[0] > 2.4);
        const elevations = [
            ...fronts,
            ...[frame.startSide, frame.endSide].flatMap((side) => wallElevations(context, side)),
        ];
        for (const front of fronts) {
            shopsAlong(context, front);
            const along: Vec2 = [front.along[0] + 0.1, front.along[1] - 0.1];
            if (!takeSpot(context, front.face, along, [3.72, 4.6])) continue;

            latticeAwning(context, front.face, along);
            lanternsUnder(context, front.face, along);
        }
        beamsOver(context, frame.axis === 'x' ? 'z' : 'x');
        putDownAlong(context, fronts, random.integer(5, 8));
        bladeSigns(context, elevations, random.integer(5, 7));
        streetBoards(context, elevations, random.integer(4, 6), 8);
        services(context, elevations);
        addOverheadCables(context, frame.axis === 'x' ? 'z' : 'x', random.integer(6, 9), [5, 8]);
        wetStreet(context, 1, random.integer(6, 9));
    },
};

/** The mass over the water, in metres: half how wide its stem is and its body, and the heights between which the one flares into the other. */
const hopper = { stem: 1.9, body: 5.9, flare: [4.6, 10.4], water: 4.7, depth: 1.7 } as const;

/** One of the four sloping undersides of the mass, cast in ribs. */
const flareSide = (context: ChunkContext, side: Side): void => {
    const { mesh, size } = context;
    const { stem, body, flare } = hopper;
    const middle = size / 2;
    // Seen from the middle, `out` metres towards `side`.
    const at = (along: number, out: number, y: number): Vec3 => {
        const [x, , z] = wallFacePoint(side, middle + along, y, 0);
        const [inX, inZ] = inwardOf[side];
        return inX ? [middle - inX * out, y, z] : [x, y, middle - inZ * out];
    };
    const slope = Math.hypot(body - stem, flare[1] - flare[0]);
    const [down, outward] = [(body - stem) / slope, (flare[1] - flare[0]) / slope];
    const [inX, inZ] = inwardOf[side];
    const normal: Vec3 = [-inX * outward, -down, -inZ * outward];
    mesh.quad(
        'megaConcrete',
        [at(-stem, stem, flare[0]), at(stem, stem, flare[0]), at(body, body, flare[1]), at(-body, body, flare[1])],
        normal,
    );
    for (const share of [-0.78, -0.26, 0.26, 0.78])
        mesh.tube('megaStained', at(share * stem, stem, flare[0]), at(share * body, body, flare[1]), 0.3, 4);
};

/** A pipe standing out of the stem under the slope at `side`, its mouth cut aslant, and what it has to pour going down into the water. */
const pouringPipe = (context: ChunkContext, side: Side, aside: number, height: number): void => {
    const { mesh, random, size } = context;
    const middle = size / 2;
    const radius = random.range(0.42, 0.62);
    const [inX, inZ] = inwardOf[side];
    const reach = random.range(3.4, 4.1);
    const point = (out: number, y: number): Vec3 => [
        middle - inX * out + (inX ? 0 : aside),
        y,
        middle - inZ * out + (inZ ? 0 : aside),
    ];
    const [root, mouth] = [point(hopper.stem - 0.1, height), point(reach, height - 0.18)];
    mesh.tube('metalRust', root, mouth, radius, 12);
    mesh.tube('metalRust', point(reach - 0.5, height - 0.15), point(reach - 0.25, height - 0.16), radius + 0.06, 12);
    mesh.tube('metalDark', point(reach - 0.01, height - 0.18), point(reach + 0.02, height - 0.18), radius - 0.06, 12);
    const [x, , z] = point(reach + 0.12, 0);
    addFall(context, [x, height - 0.3, z], radius * 0.7, -0.1);
    addFoam(context, [x, z], [0.9, 0.9], -0.09, 'sewerFall');
};

/**
 * A hall the megastructure drains into: black water from wall to wall but for a walk round it, and standing in it on one stem a building that
 * widens as it climbs until it is the whole of the ceiling. Pipes come out of it on every side and have never stopped.
 */
const outfallBasin: Archetype = {
    zone: 'megastructure',
    label: 'Outfall basin',
    weight: 2.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, ceilingHeight } = context;
        const middle = size / 2;
        const { stem, body, flare, water, depth } = hopper;
        addPool(context, rectAround([middle, middle], water), {
            depth,
            copingWidth: 0.5,
            stepsFrom: random.pick(sides),
            underwaterLights: false,
            finish: { coping: 'megaConcrete', tile: 'megaStained', water: 'sewerWater' },
        });
        const foot = rectAround([middle, middle], stem);
        mesh.box('megaStained', [foot.x0, -depth, foot.z0], [foot.x1, flare[0], foot.z1], ['top', 'bottom']);
        context.addBoxCollider(foot, { bottom: -depth });
        for (const side of sides) flareSide(context, side);

        const mass = rectAround([middle, middle], body);
        mesh.box('megaConcrete', [mass.x0, flare[1], mass.z0], [mass.x1, ceilingHeight, mass.z1], ['top', 'bottom']);
        for (const face of rectFaces(mass, 'out')) {
            for (const y of [flare[1], flare[1] + 6.2, flare[1] + 12.4])
                mesh.box('megaConcrete', face.at(-0.35, y, 0), face.at(face.length + 0.35, y + 0.7, 0.5));
            windowFace(context, face, [flare[1] + 5.6, flare[1] + 1.4], random.range(0.14, 0.26), 1.25);
            windowFace(context, face, [ceilingHeight - 1.5, flare[1] + 13.8], random.range(0.03, 0.08), 1.5);
        }

        for (const side of sides) {
            const pipes = random.integer(1, 2);
            for (let pipe = 0; pipe < pipes; pipe++)
                pouringPipe(
                    context,
                    side,
                    pipes === 1 ? random.range(-0.6, 0.6) : pipe * 2.1 - 1.05,
                    random.range(3, 4.1),
                );
        }
        // Lamps on the rim at two corners, looking up the underside.
        for (const [x, z] of random
            .shuffle([
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1],
            ] as Vec2[])
            .slice(0, 3)) {
            const [atX, atZ] = [middle + x * (water + 0.15), middle + z * (water + 0.15)];
            addGlow(
                context,
                'coldLight' satisfies MaterialKey,
                { behavior: steadyLight, lightPosition: [atX - x * 0.6, 1, atZ - z * 0.6], candela: 11 },
                (glow) => mesh.box(glow, [atX - 0.16, 0.06, atZ - 0.16], [atX + 0.16, 0.34, atZ + 0.16]),
            );
        }
        for (const [x, z] of [
            [1.3, 1.3],
            [size - 1.3, size - 1.3],
        ] as Vec2[])
            if (random.chance(0.6)) addSteamVent(context, [x, z]);
        context.addSight([middle, middle], body, 'dreadful');
    },
};

export const concreteAndNeon = { buttressStreet, lanternMarket, outfallBasin } satisfies Record<string, Archetype>;
