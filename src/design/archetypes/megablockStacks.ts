import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addSlab } from '../../construction/elements/organic';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { addWindowRows } from '../../construction/props/sprawlProps';
import { rectCenter, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addMass,
    adverts,
    airBridge,
    alongOfRect,
    bandRect,
    bladeSigns,
    type Elevation,
    faceOfRect,
    foodStall,
    layDecks,
    litter,
    neonLine,
    oppositeSide,
    plainWindows,
    scatterSigns,
    services,
    shopsAlong,
    soffitLamp,
    wall,
    wallElevations,
    wetStreet,
} from './megablockKit';
import { outsideOf, railing } from './megastructureParts';
import { type AxisFrame, axisFrame, axisFrameTowards, mouthAcross, preferredAxis, quarterTurns } from './recipes';

/** From one walkway to the next, and the length of a flight between them. */
const storey = 4.3;
const run = flightLength(storey);
const deckWidth = 1.9;
const flightWidth = 1.4;
/** How far a bank stands back from an end wall whose doorway opens beside it, and how high its passages are. */
const setback = 2.8;
const passageHeight = 3.7;

/** The way a flight takes on the floor, from `from` towards `to`, in radians. */
const headingFrom = (from: Vec2, to: Vec2): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

/** The gap a bank of blocks leaves for the way through the edge behind it, if there is one. */
const passageOf = (context: ChunkContext, side: Side): Vec2[] => {
    const { shape } = context.info.edges[side];
    if (shape.kind === 'wall') return [];
    if (shape.kind !== 'open') return [[Math.max(0, shape.start - 0.3), Math.min(context.size, shape.end + 0.3)]];

    return [mouthAcross(context, side)];
};

/** How much of its edge a bank against `side` fills: short of an end wall where a doorway opens into it. */
const bankSpan = (context: ChunkContext, side: Side, depth: number): Vec2 => {
    const { size } = context;
    const alongX = side === 'n' || side === 's';
    const reach: Vec2 = side === 'n' || side === 'w' ? [0, depth + 0.3] : [size - depth - 0.3, size];
    const standsBack = (end: Side): boolean => {
        const { shape } = context.info.edges[end];
        const span = shape.kind === 'open' ? null : openSpanOf(shape);
        return !!span && span[0] < reach[1] && span[1] > reach[0];
    };
    return [standsBack(alongX ? 'w' : 'n') ? setback : 0, size - (standsBack(alongX ? 'e' : 's') ? setback : 0)];
};

/** The upper storeys of a block, now and then leaning out over the street, and the elevation they show it. */
const upperBlock = (
    context: ChunkContext,
    side: Side,
    along: Vec2,
    { depth, from, top }: { depth: number; from: number; top: number },
): Elevation => {
    const { random, mesh, size } = context;
    const reach = depth + (random.chance(0.65) ? random.range(0.5, 1.8) : 0);
    const rect = bandRect(side, along, reach, size);
    mesh.box('blockConcrete', [rect.x0, from, rect.z0], [rect.x1, top, rect.z1], ['top']);
    const face = { side, depth: reach - wall };
    const inner: Vec2 = [along[0] + 0.4, along[1] - 0.4];
    if (random.chance(0.45)) addWindowRows(context, face, inner, { firstFloor: from + 0.7, top, lit: 0.18 });
    else plainWindows(context, face, inner, [from, top], 0.24);
    if (random.chance(0.6)) neonLine(context, face, [along[0], from + 0.05], [along[1], from + 0.05]);
    return { face, along: inner, height: top, base: from };
};

type Bank = { span: Vec2; rects: Rect[]; low: Elevation[]; high: Elevation[] };

/**
 * A bank of blocks along the edge at `side`, `depth` metres deep: plain fronts up to where the walkways end,
 * the storeys over them leaning out by a room, and a low passage under it wherever the edge opens.
 */
const addBank = (context: ChunkContext, side: Side, depth: number): Bank => {
    const { random, size } = context;
    const span = bankSpan(context, side, depth);
    const passages = passageOf(context, side);
    if (span[0] === 0 && span[1] === size) context.builtOver.add(side);
    const bank: Bank = { span, rects: [], low: [], high: [] };
    const raise = (along: Vec2, base: number) => {
        const [shoulder, top] = [random.range(13.4, 17), random.range(22, 38)];
        const rect = bandRect(side, along, depth, size);
        bank.rects.push(rect);
        addMass(context, rect, shoulder, base);
        if (base) context.mesh.level('blockConcrete', rect, base, 'down');
        context.addBoxCollider(rect, base ? { bottom: base } : {});
        const elevation: Elevation = { face: { side, depth: depth - wall }, along, height: shoulder, base };
        bank.low.push(elevation);
        bank.high.push(upperBlock(context, side, along, { depth, from: shoulder, top }));
        plainWindows(context, faceOfRect(rect, oppositeSide(side), size), [along[0] + 0.4, along[1] - 0.4], [4, top]);
        const ends = side === 'n' || side === 's' ? (['w', 'e'] as const) : (['n', 's'] as const);
        for (const end of ends) {
            const [from, to] = alongOfRect(rect, end);
            plainWindows(context, faceOfRect(rect, end, size), [from + 0.3, to - 0.3], [4.4, top]);
        }
    };
    for (const piece of outsideOf(span, passages)) {
        const cuts = piece[1] - piece[0] > 7 ? [piece[0], (piece[0] + piece[1]) / 2 + random.range(-1, 1)] : [piece[0]];
        cuts.forEach((from, index) => raise([from, cuts[index + 1] ?? piece[1]], 0));
        context.placement.reserve(bandRect(side, piece, depth, size));
    }
    for (const passage of passages) {
        const over: Vec2 = [Math.max(span[0], passage[0]), Math.min(span[1], passage[1])];
        if (over[1] - over[0] < 0.3) continue;

        raise(over, passageHeight);
        const mouth = bandRect(side, over, depth, size);
        context.placement.reserve(bandRect(side, over, depth + deckWidth, size));
        soffitLamp(context, rectCenter(mouth), passageHeight, 8);
        neonLine(context, { side, depth: depth - wall }, [over[0], passageHeight], [over[1], passageHeight]);
    }
    return bank;
};

/** Shops at the street and along each walkway of a bank, and windows wherever there are none. */
const dressBank = (context: ChunkContext, { low }: Bank, floors: readonly number[]): void => {
    for (const elevation of low) {
        const { face, along, base = 0, height } = elevation;
        const inner: Vec2 = [along[0] + 0.15, along[1] - 0.15];
        for (const floor of floors) {
            if (floor < base) continue;
            if (floor === 0 || context.random.chance(0.6)) shopsAlong(context, { ...elevation, along: inner }, floor);
            else plainWindows(context, face, inner, [floor - 0.1, floor + storey], 0.4);
        }
        const over = Math.max(...floors) + storey;
        plainWindows(context, face, inner, [over, height], 0.3);
    }
};

/** Closed bridges slung between the two sides of a street far overhead, no two of them square to it. */
const highBridges = (context: ChunkContext, frame: AxisFrame, count: number): void => {
    const { random, size } = context;
    for (let bridge = 0; bridge < count; bridge++) {
        const along = random.range(3, size - 3);
        const slant = random.range(-3, 3);
        const height = 17.5 + bridge * 5.5 + random.range(0, 2);
        const [from, to] = [frame.point(along, 1), frame.point(Math.min(15, Math.max(1, along + slant)), size - 1)];
        airBridge(context, from, to, height, random.range(1.8, 2.8));
    }
};

/**
 * The walkways of a street stacked on itself, drawn along `u` from whichever end the stairs climb from and
 * across `v`: a deck along both banks at each storey, bridges between them, a flight from the street to the
 * first bridge and one from there back to the second storey.
 */
const stackWalkways = (context: ChunkContext, frame: AxisFrame, banks: [Bank, Bank], depths: Vec2, flip: boolean) => {
    const { random, size } = context;
    const v = (across: number) => (flip ? size - across : across);
    const rect = ([u0, u1]: Vec2, [v0, v1]: Vec2): Rect => frame.rect([u0, u1], [v(v0), v(v1)]);
    const [start, end] = [
        Math.max(...banks.map(({ span: [from] }) => from)),
        Math.min(...banks.map(({ span }) => span[1])),
    ];
    const reversed = frame.startSide === 'e' || frame.startSide === 's';
    const lo = Math.max(0.4, reversed ? size - end : start);
    const hi = Math.min(size - 0.4, reversed ? size - start : end);
    const foot = lo + 1.6 + random.range(0, Math.max(0, hi - lo - run - 3.2));
    const head = foot + run;
    const [near, far] = [depths[0] + deckWidth, size - depths[1] - deckWidth];
    const decks = [rect([lo, hi], [depths[0], near]), rect([lo, hi], [far, size - depths[1]])];
    const across: Vec2 = [near, far];
    const [atFoot, atHead] = [rect([foot - 1.6, foot], across), rect([head, head + 1.6], across)];
    const [nearBand, farBand]: Vec2[] = [
        [near, near + flightWidth],
        [far - flightWidth, far],
    ];
    const blocks = banks.flatMap((bank) => bank.rects);
    const first = [...decks, atHead, ...(random.chance(0.5) ? [atFoot] : [])];
    layDecks(context, storey, first, [
        ...blocks,
        rect([head - 0.2, head], nearBand),
        rect([head - 0.2, head], farBand),
    ]);
    const second = [...decks, atFoot, ...(random.chance(0.4) ? [atHead] : [])];
    layDecks(context, storey * 2, second, [...blocks, rect([foot, foot + 0.2], farBand)]);

    const climb = ([v0, v1]: Vec2, [from, to]: Vec2, floor: number) => {
        const middle = v((v0 + v1) / 2);
        const [start, end] = [frame.point(from, middle), frame.point(to, middle)];
        addFlight(context, {
            start,
            heading: headingFrom(start, end),
            width: flightWidth,
            from: floor,
            to: floor + storey,
            material: 'blockConcrete',
            sideMaterial: 'metalDark',
            support: { kind: 'floating' },
            left: railing,
            right: railing,
        });
    };
    climb(nearBand, [foot, head], 0);
    climb(farBand, [head, foot], storey);
    for (const deck of decks)
        for (const u of [4, 12]) {
            const [x, z] = rectCenter(deck);
            const middle = frame.axis === 'x' ? z : x;
            soffitLamp(context, frame.point(u, middle), (u === 4 ? storey : storey * 2) - 0.32);
        }
};

/**
 * A street stacked three storeys deep: shops at the paving and along the walkways hung over it, bridges
 * across from one side to the other, stairs climbing between them, blocks leaning out above and more
 * bridges, closed and lit, going over far overhead. Ways lead out beneath the blocks.
 */
const stackedStreet: Archetype = {
    zone: 'megablock',
    label: 'Stacked street',
    weight: 6,
    blockPlace: 'stacked',
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const base = axisFrame(preferredAxis(context));
        const frame = random.chance(0.5) ? base : axisFrameTowards(base.startSide);
        const flip = random.chance(0.5);
        const depths: Vec2 = [random.range(2.3, 2.8), random.range(2.3, 2.8)];
        const [nearSide, farSide] = flip ? [...base.acrossSides].reverse() : base.acrossSides;
        const banks: [Bank, Bank] = [addBank(context, nearSide, depths[0]), addBank(context, farSide, depths[1])];
        for (const bank of banks) dressBank(context, bank, [0, storey, storey * 2]);
        stackWalkways(context, frame, banks, depths, flip);

        const [low, high] = [banks.flatMap((bank) => bank.low), banks.flatMap((bank) => bank.high)];
        const ends = [base.startSide, base.endSide].flatMap((side) => wallElevations(context, side));
        scatterSigns(context, [...low, ...ends], random.integer(5, 8), [2.8, 15]);
        bladeSigns(context, high, random.integer(3, 6));
        adverts(context, [...high, ...ends], random.integer(1, 3));
        services(context, [...low.filter(({ base: foot }) => !foot), ...ends]);
        highBridges(context, base, random.integer(2, 3));
        foodStall(
            context,
            low.filter(({ base: foot }) => !foot),
        );
        for (let item = 0; item < 3; item++) litter(context, random.pick(low), 0.95);
        wetStreet(context, 1, random.integer(4, 7));
    },
};

const ring: Vec2 = [1.6, 4.2];

/** The four strips of a square of walkway along the chunk's border, none over another. */
const ringDecks = (size: number, [outer, inner]: Vec2): Rect[] => [
    rectOf(outer, outer, size - outer, inner),
    rectOf(outer, size - inner, size - outer, size - outer),
    rectOf(outer, inner, inner, size - inner),
    rectOf(size - inner, inner, size - outer, size - inner),
];

/** Blocks hung over the open edges of a crossing from high up, and pillars under its walkways. */
const hangBlocks = (context: ChunkContext): Elevation[] => {
    const { random, size, mesh } = context;
    for (const x of [ring[1] - 0.4, size - ring[1] + 0.4])
        for (const z of [ring[1] - 0.4, size - ring[1] + 0.4]) {
            mesh.cylinder('blockConcrete', [x, z], 0.34, [0, storey * 2 - 0.3], { segments: 10, capped: false });
            context.addCircleCollider([x, z], 0.36);
        }
    return sides.flatMap((side) => {
        if (context.info.edges[side].shape.kind !== 'open') return [];

        const [foot, reach] = [random.range(13, 16), random.range(1.6, 3.6)];
        const middle = random.range(6, 10);
        return (
            [
                [0, middle],
                [middle, size],
            ] as Vec2[]
        ).map((along, index) => {
            const depth = reach + index * random.range(-0.8, 0.8);
            const [from, top] = [foot + index * random.range(-1.5, 3), random.range(26, 38)];
            const rect = bandRect(side, along, depth, size);
            mesh.box('blockConcrete', [rect.x0, from, rect.z0], [rect.x1, top, rect.z1], ['top']);
            const face = { side, depth: depth - wall };
            plainWindows(context, face, [along[0] + 0.4, along[1] - 0.4], [from, top], 0.24);
            plainWindows(
                context,
                faceOfRect(rect, oppositeSide(side), size),
                [along[0] + 0.4, along[1] - 0.4],
                [from, top],
            );
            neonLine(context, face, [along[0], from + 0.05], [along[1], from + 0.05]);
            return { face, along: [along[0] + 0.3, along[1] - 0.3] as Vec2, height: top, base: from };
        });
    });
};

/** A knot of walkways as laid out from one corner, turned about the middle of the chunk to lie any way. */
type Knot = {
    turn: (point: Vec2) => Vec2;
    lay: (height: number, decks: Rect[], joins: Rect[]) => void;
    climb: (start: Vec2, end: Vec2, heights: Vec2, width: number) => void;
};

const knotOf = (context: ChunkContext, fronts: readonly Rect[]): Knot => {
    const turn = quarterTurns(context.size, context.random.integer(0, 3));
    const turned = ({ x0, z0, x1, z1 }: Rect): Rect => {
        const [a, b] = [turn([x0, z0]), turn([x1, z1])];
        return rectOf(a[0], a[1], b[0], b[1]);
    };
    return {
        turn,
        lay: (height, decks, joins) => layDecks(context, height, decks.map(turned), [...fronts, ...joins.map(turned)]),
        climb: (start, end, [from, to], width) =>
            addFlight(context, {
                start: turn(start),
                heading: headingFrom(turn(start), turn(end)),
                width,
                from,
                to,
                material: 'blockConcrete',
                sideMaterial: 'metalDark',
                support: { kind: 'floating' },
                left: railing,
                right: railing,
            }),
    };
};

/** The square of walkway a storey up, a bridge across it, and the stair to it from the paving. */
const layFirstStorey = ({ random, size }: ChunkContext, { lay, climb }: Knot): void => {
    const [, inner] = ring;
    const far = size - inner;
    const middle = random.chance(0.7) ? [rectOf(inner, 9, far, 10.6)] : [];
    lay(storey, [...ringDecks(size, ring), ...middle], [rectOf(far - 0.2, 4.4, far, 5.8)]);
    climb([far - run, 5.1], [far, 5.1], [0, storey], 1.4);
};

/** The second storey over it: two corners joined by the bridge cut slantwise, and at times a way round between them. */
const laySecondStorey = (context: ChunkContext, { turn, lay, climb }: Knot): void => {
    const { random, size } = context;
    const [outer, inner] = ring;
    const [second, far] = [storey * 2, size - inner];
    const corners = [rectOf(outer, outer, inner, inner), rectOf(far, far, size - outer, size - outer)];
    const loop = random.chance(0.5)
        ? [
              rectOf(size - outer - 1.6, inner, size - outer, far),
              rectOf(far, outer, size - outer, inner),
              rectOf(inner, outer, far, outer + 1.4),
          ]
        : [];
    const landings = [
        rectOf(inner, 3.07, inner + 0.6, inner),
        rectOf(3.07, inner, inner, inner + 0.6),
        rectOf(far - 0.6, far, far, 12.93),
        rectOf(far, far - 0.6, 12.93, far),
        rectOf(outer + 0.05, inner, outer + 1.25, inner + 0.2),
    ];
    lay(second, [...corners, ...loop], landings);
    climb([outer + 0.65, inner + run], [outer + 0.65, inner], [storey, second], 1.2);
    const slant: Vec2[] = [
        [inner, 3.07],
        [12.93, far],
        [far, 12.93],
        [3.07, inner],
    ];
    addSlab(context, slant.map(turn), second + 0.006, {
        thickness: 0.32,
        material: 'blockPaving',
        sideMaterial: 'metalDark',
        underside: 'blockConcrete',
        guard: railing,
        openEdges: [1, 3],
    });
};

/**
 * A crossing with its bridges in a knot: a square of walkway all round it a storey up, one bridge across the
 * middle, a stair from the paving, another from the walkway to a second storey, and from there a bridge cut
 * slantwise over everything to the far corner. Blocks hang over the ways in.
 */
const bridgeKnot: Archetype = {
    zone: 'megablock',
    label: 'Bridge knot',
    weight: 5,
    blockPlace: 'stacked',
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const banks = sides
            .filter((side) => context.info.edges[side].shape.kind !== 'open')
            .map((side) => addBank(context, side, ring[0]));
        const knot = knotOf(
            context,
            banks.flatMap(({ rects }) => rects),
        );
        layFirstStorey(context, knot);
        laySecondStorey(context, knot);

        for (const bank of banks) dressBank(context, bank, [0, storey, storey * 2]);
        const high = [...hangBlocks(context), ...banks.flatMap((bank) => bank.high)];
        const low = banks.flatMap((bank) => bank.low);
        const elevations = [...high, ...low];
        for (const spot of [
            [3, 8],
            [13, 8],
            [8, 3],
            [8, 13],
        ] as Vec2[])
            soffitLamp(context, spot, storey - 0.32, 7);
        scatterSigns(context, elevations, random.integer(9, 13), [2.8, 20]);
        bladeSigns(context, high, random.integer(4, 7));
        adverts(context, high, random.integer(1, 3));
        highBridges(context, axisFrame(random.chance(0.5) ? 'x' : 'z'), random.integer(1, 3));
        wetStreet(context, 1, random.integer(4, 7));
    },
};

export const megablockStacks = { stackedStreet, bridgeKnot } satisfies Record<string, Archetype>;
