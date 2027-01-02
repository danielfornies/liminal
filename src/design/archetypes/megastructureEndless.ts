import type { ChunkContext } from '../../construction/ChunkContext';
import { borderPoint, endSides, openSpanOf, otherAxis } from '../../construction/edgeFrame';
import { addGlow } from '../../construction/elements/lighting';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { edgeOpeningTop } from '../../construction/walls';
import { outsideOf } from '../../shared/geometry';
import { clamp, middleOfSpan } from '../../shared/math';
import { rectAround, rectBetween, rectCenter, rectCorners, rectOf, rectsOverlap, unionRect } from '../../shared/rect';
import type { Axis, Rect, Vec2 } from '../../types/geometry';
import { inwardOf, oppositeSide, type Side, sides } from '../../types/world';
import { causewayLamp, causewayWalk } from '../causeways';
import { endlessView } from '../endlessRooms';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalistKit';
import { dressFace, type Face, lightsGoingDown, rectFaces } from './megastructureFacades';
import { cellFace, coldBulb, windowFace } from './megastructureParts';
import { solidSides, turnsToward } from './recipes';

/**
 * The places where the megastructure shows itself whole. Where a side of one of these rooms leads nowhere there is no wall,
 * and the storeys and towers of the structure go on ahead as they do overhead and underfoot, out to where the haze has them
 * (`endlessView`). Every way in is a doorway in the foot of a tower that stands in the same void.
 */

/** How far up and down the view goes: past the top and the foot of whatever the rooms next door build. */
const reach = endlessView.reach;
/** How far in from the edge of the room the view begins, in metres: in front of its walls, which stand unseen behind it. */
const viewInset = endlessView.inset;
/** How far a gate's tower stands out into the void, and how much of it there is either side of its doorway. */
const gateTower = { depth: 1.1, jamb: 1.5 } as const;
/** How deep the landing before a gate is from the edge of the room, and how near its corners a bridge may set out from it. */
const landing = { depth: 2.3, keepsIn: 4.2 } as const;
/** How high every deck stands over the floors it meets, and how wide a bridge is. */
const deckTop = 0.02;
const bridgeWidth = 2.1;

/** The point `along` the edge at `side` and `depth` metres in from it. */
const fromEdge = (context: ChunkContext, side: Side, along: number, depth: number): Vec2 => {
    const [x, z] = borderPoint(context.size, side, along);
    const [inX, inZ] = inwardOf[side];
    return [x + inX * depth, z + inZ * depth];
};

const rectFromEdge = (context: ChunkContext, side: Side, along: Vec2, depth: Vec2): Rect =>
    rectBetween(fromEdge(context, side, along[0], depth[0]), fromEdge(context, side, along[1], depth[1]));

/** An upright face looking in from `side`, over the stretch `along` it, `depth` metres in from the edge. */
const faceFromEdge = (context: ChunkContext, side: Side, along: Vec2, depth: number): Face => ({
    at: (from, height, out) => {
        const [x, z] = fromEdge(context, side, along[0] + from, depth + out);
        return [x, height, z];
    },
    normal: [inwardOf[side][0], 0, inwardOf[side][1]],
    length: along[1] - along[0],
});

/** Opens `side` onto the structure along `spans`, from far below the floor to far over the roof. */
const openView = (context: ChunkContext, side: Side, spans: readonly Vec2[]): void =>
    context.mesh.withoutHolding(() => {
        for (const span of spans) {
            // Taken, so no moulding and nothing hung on the unseen wall comes through the view.
            context.mountOnWall(side, span, [0, context.ceilingHeight]);
            const { at, normal, length } = faceFromEdge(context, side, span, viewInset);
            context.mesh.quad(
                'endlessView',
                [at(0, -reach, 0), at(length, -reach, 0), at(length, reach, 0), at(0, reach, 0)],
                normal,
            );
        }
    });

/** The stretch of an edge its gate's tower takes up, or nothing where the edge is closed. */
const towerSpan = (context: ChunkContext, side: Side): Vec2 | undefined => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return undefined;

    return [Math.max(0, span[0] - gateTower.jamb), Math.min(context.size, span[1] + gateTower.jamb)];
};

/**
 * The tower a way in is cut through: it climbs out of the depths and on overhead past anything that can be seen, with a few windows
 * all the way, and a lamp over the doorway.
 */
const raiseGate = (context: ChunkContext, side: Side): void => {
    const doorway = openSpanOf(context.info.edges[side].shape);
    const tower = towerSpan(context, side);
    if (!doorway || !tower) return;

    const { mesh, random } = context;
    const head = edgeOpeningTop(context, side);
    const body = ([from, to]: Vec2, [bottom, top]: Vec2): Rect => {
        const rect = rectFromEdge(context, side, [from, to], [0, gateTower.depth]);
        mesh.box('megaPanel', [rect.x0, bottom, rect.z0], [rect.x1, top, rect.z1], ['bottom']);
        return rect;
    };
    body(tower, [-reach, -0.6]);
    body(tower, [head, reach]);
    for (const jamb of [
        [tower[0], doorway[0]],
        [doorway[1], tower[1]],
    ] as Vec2[])
        if (jamb[1] - jamb[0] > 0.05) context.addBoxCollider(body(jamb, [-0.6, head]));

    const face = faceFromEdge(context, side, tower, gateTower.depth);
    windowFace(context, face, [-3, -44], random.range(0.05, 0.1), 1.3);
    lightsGoingDown(context, face, [-46, 6 - reach], `gate:${side}`);
    windowFace(context, face, [reach - 30, head + 14], random.range(0.05, 0.1), 1.5);
    for (let y = -7; y > -60; y -= random.range(8, 13)) {
        mesh.box('megaConcrete', face.at(0, y, 0), face.at(face.length, y + 0.5, 0.35));
    }
    mesh.box('megaConcrete', face.at(0, head, 0), face.at(face.length, head + 0.45, 0.4));
    mesh.box('lightSeam', face.at(0.3, head - 0.05, 0.2), face.at(face.length - 0.3, head, 0.28));
    const [x, z] = fromEdge(context, side, middleOfSpan(doorway), gateTower.depth + 0.7);
    coldBulb(context, [x, Math.min(head + 0.9, 5.2), z], undefined, { candela: 9, neverDead: true });
};

/** The view either side of a gate's tower, or all along a side that leads nowhere, between `along`. */
const openRound = (context: ChunkContext, side: Side, along: Vec2 = [0, context.size]): void => {
    const tower = towerSpan(context, side);
    openView(context, side, outsideOf(along, tower ? [tower] : []));
};

/**
 * A rail from `from` to `to`, which run along one axis, left out where it would cross one of `decks`, so a walk that turns
 * from one deck onto the next is never shut.
 */
const railPast = (context: ChunkContext, from: Vec2, to: Vec2, decks: readonly Rect[]): void => {
    const axis: Axis = Math.abs(from[0] - to[0]) > Math.abs(from[1] - to[1]) ? 'x' : 'z';
    const [run, level] = axis === 'x' ? [0, 1] : [1, 0];
    const across = otherAxis(axis);
    const spanOn = (rect: Rect, on: Axis): Vec2 => (on === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1]);
    const crossed = decks
        .filter((deck) => {
            const [low, high] = spanOn(deck, across);
            return from[level] > low + 0.02 && from[level] < high - 0.02;
        })
        .map((deck) => spanOn(deck, axis));
    const [start, end] = [Math.min(from[run], to[run]), Math.max(from[run], to[run])];
    const point = (along: number): Vec2 => (axis === 'x' ? [along, from[1]] : [from[0], along]);
    for (const [a, b] of outsideOf([start, end], crossed)) addEdgeGuard(context, point(a), point(b), deckTop, wall);
};

/** How deep a deck is cast: as deep as what it carries and how far it reaches would ask for. */
const girder = { landing: 1.5, bridge: causewayWalk.deep } as const;
/** What keeps anyone from stepping off: a wall of the same concrete, low enough to look down over. */
const wall = { style: 'parapet', material: 'megaConcrete', height: causewayWalk.wall } as const;

/** A deck over the void, cast `thickness` deep in one piece with whatever holds it, with no wall of its own. */
const layDeck = (context: ChunkContext, outline: readonly Vec2[], thickness: number): void =>
    addSlab(context, outline, deckTop, {
        thickness,
        material: 'megaFloor',
        sideMaterial: 'megaConcrete',
        guard: false,
    });

/** What a landing rests on: three courses of corbel stepping back down the face of the tower behind it. */
const corbelUnder = (context: ChunkContext, side: Side, along: Vec2): void => {
    for (const [step, depth] of [0.9, 0.62, 0.34].entries()) {
        const out = gateTower.depth + (landing.depth - gateTower.depth) * depth;
        const rect = rectFromEdge(context, side, along, [0, out]);
        const top = deckTop - girder.landing - step * 1.3;
        context.mesh.box('megaConcrete', [rect.x0, top - 1.3, rect.z0], [rect.x1, top, rect.z1], ['top']);
    }
};

/** The deck before a gate, along the foot of its tower and as far along as a bridge needs to set out from it. */
type Landing = { side: Side; rect: Rect; along: Vec2; bridge: Vec2 };

const landingAt = (context: ChunkContext, side: Side, width: number): Landing[] => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return [];

    const { size } = context;
    const middle = clamp(middleOfSpan(span), landing.keepsIn, size - landing.keepsIn);
    const bridge: Vec2 = [middle - width / 2, middle + width / 2];
    const along: Vec2 = [
        Math.max(0, Math.min(span[0] - 0.5, bridge[0] - 0.2)),
        Math.min(size, Math.max(span[1] + 0.5, bridge[1] + 0.2)),
    ];
    return [{ side, rect: rectFromEdge(context, side, along, [0, landing.depth]), along, bridge }];
};

/** How far a corner pier stands in from the corner it fills, and half how thick it is. */
const cornerPier = { at: 1.25, half: 0.9 } as const;

/**
 * The frame the room hangs in: piers in whichever corners no landing takes, rising from out of sight to out of sight, and
 * great beams cast between them overhead and underfoot, storey over storey.
 */
const raiseFrame = (context: ChunkContext, landings: readonly Landing[]): void => {
    const { size, mesh, random } = context;
    const { at, half } = cornerPier;
    const gates = new Set(landings.map(({ side }) => side));
    // None stands between two sides that both lead nowhere, where it would be in the middle of the view.
    const isFree = ([x, z]: Vec2) =>
        (gates.has(x < size / 2 ? 'w' : 'e') || gates.has(z < size / 2 ? 'n' : 's')) &&
        !landings.some(({ rect }) => rectsOverlap(rectAround([x, z], half + 0.1), rect));
    const standing = [
        [at, at],
        [size - at, at],
        [size - at, size - at],
        [at, size - at],
    ].map((spot): Vec2 | undefined => (isFree(spot as Vec2) ? (spot as Vec2) : undefined));
    for (const spot of standing) {
        if (!spot) continue;

        const body = rectAround(spot, half);
        mesh.box('megaConcrete', [body.x0, -reach, body.z0], [body.x1, reach, body.z1], ['top', 'bottom']);
        for (let y = -40; y < 60; y += random.range(7, 12)) {
            const collar = rectAround(spot, half + 0.16);
            mesh.box('megaPanel', [collar.x0, y, collar.z0], [collar.x1, y + random.range(0.6, 1.6), collar.z1]);
        }
    }
    standing.forEach((from, index) => {
        const to = standing[(index + 1) % standing.length];
        if (!from || !to) return;

        for (const y of [random.range(-30, -14), random.range(13, 19), random.range(28, 44)]) {
            const beam = unionRect(rectAround(from, half * 0.8), rectAround(to, half * 0.8));
            const deep = random.range(1.8, 3.6);
            mesh.box('megaConcrete', [beam.x0, y, beam.z0], [beam.x1, y + deep, beam.z1]);
            mesh.box(
                'megaPanel',
                [beam.x0 - 0.12, y + deep * 0.3, beam.z0 - 0.12],
                [beam.x1 + 0.12, y + deep * 0.55, beam.z1 + 0.12],
            );
        }
    });
};

/** A block of white light at `[x, z]` on a plinth of its own, and nothing to say what it is for. It has never gone out. */
const standLamp = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    const [plinth, block] = [rectAround([x, z], 0.3), rectAround([x, z], 0.2)];
    const head = 0.86;
    mesh.box('megaConcrete', [plinth.x0, deckTop, plinth.z0], [plinth.x1, head, plinth.z1], ['bottom']);
    context.addBoxCollider(plinth, { top: head + 0.3 });
    addGlow(context, 'whiteBlock', { lightPosition: [x, head + 0.7, z], candela: 6 }, (slot) =>
        mesh.box(slot, [block.x0, head, block.z0], [block.x1, head + 0.28, block.z1], ['bottom']),
    );
};

/** How far each way from its middle the platform of a crossing goes. */
const platformHalf = 2.7;

/**
 * The middle of a crossing: the head of a pier as broad as a house that goes down out of sight, a slab to sit on, and a
 * lamp.
 */
const layPlatform = (context: ChunkContext, gaps: Partial<Record<Side, Vec2>>): void => {
    const { size, mesh, random } = context;
    const middle: Vec2 = [size / 2, size / 2];
    const platform = rectAround(middle, platformHalf);
    layDeck(context, rectCorners(platform), girder.bridge);
    for (const [half, from, to] of [
        [platformHalf + 0.22, -girder.bridge + 0.4, -girder.bridge - 1.4],
        [platformHalf - 0.12, -girder.bridge - 1.4, -reach],
    ]) {
        const body = rectAround(middle, half);
        mesh.box('megaPanel', [body.x0, to, body.z0], [body.x1, from, body.z1], to === -reach ? ['bottom'] : []);
    }
    rectFaces(rectAround(middle, platformHalf - 0.12), 'out').forEach((face, index) => {
        windowFace(context, face, [-6, -46], 0.08, 1.2);
        lightsGoingDown(context, face, [-50, 6 - reach], `pier${index}`);
    });
    guardHub(context, platformHalf, gaps);
    const bench = rectAround(middle, 1.1, 0.34);
    mesh.box('megaPaleConcrete', [bench.x0, deckTop, bench.z0], [bench.x1, 0.47, bench.z1], ['bottom']);
    context.addBoxCollider(bench, { top: 0.45 });
    context.addSeat([middle[0], 0.47, middle[1]], { span: 0.8, backless: true });
    const corner = platformHalf - 0.62;
    const [x, z] = [middle[0] + random.pick([-corner, corner]), middle[1] + random.pick([-corner, corner])];
    standLamp(context, [x, z]);
};

/** What bridges meet on in the middle of a room: half how broad it is, and how wide the bridges to it are, and whether only the sides
 * with a gate open on the structure here, what is past the others being laid for many rooms at once (`rendering/CausewaySides.ts`). */
type Hub = { half: number; width: number; opensOn?: 'gates' };

/**
 * A bridge from every way in, over a void with no floor, no roof and no walls, to the edge of a `hub` in the middle. A side left wholly open
 * has no gate: its bridge runs straight on into the next room. Returns where along each edge of the hub one comes in.
 */
const layBridges = (
    context: ChunkContext,
    { half, width, opensOn }: Hub,
): { gaps: Partial<Record<Side, Vec2>>; landings: Landing[] } => {
    const { size } = context;
    const whole = rectOf(0, 0, size, size);
    context.floorHoles.push(whole);
    context.ceilingHoles.push(whole);

    const isOnward = (side: Side) => context.info.edges[side].shape.kind === 'open';
    const landings = sides.filter((side) => !isOnward(side)).flatMap((side) => landingAt(context, side, width));
    const inset = size / 2 - half;
    const gaps: Partial<Record<Side, Vec2>> = {};
    for (const side of sides) {
        if (isOnward(side)) {
            const span: Vec2 = [(size - width) / 2, (size + width) / 2];
            gaps[side] = span;
            layDeck(context, rectCorners(rectFromEdge(context, side, span, [0, inset + 0.05])), girder.bridge);
            for (const at of span)
                addEdgeGuard(
                    context,
                    fromEdge(context, side, at, 0),
                    fromEdge(context, side, at, inset),
                    deckTop,
                    wall,
                );
            continue;
        }
        if (opensOn !== 'gates' || openSpanOf(context.info.edges[side].shape)) openRound(context, side);
        // No moulding, and nothing hung on a wall that is not seen.
        else context.mountOnWall(side, [0, size], [0, context.ceilingHeight]);
        raiseGate(context, side);
    }
    for (const { side, rect, along, bridge } of landings) {
        layDeck(context, rectCorners(rect), girder.landing);
        corbelUnder(context, side, along);
        const others = landings.filter((other) => other.side !== side).map((other) => other.rect);
        for (const [from, to] of outsideOf(along, [bridge]))
            railPast(
                context,
                fromEdge(context, side, from, landing.depth),
                fromEdge(context, side, to, landing.depth),
                others,
            );
        for (const end of along)
            railPast(
                context,
                fromEdge(context, side, end, gateTower.depth),
                fromEdge(context, side, end, landing.depth),
                others,
            );
        const meets = clamp(middleOfSpan(bridge), inset + width / 2, size - inset - width / 2);
        const gap: Vec2 = [meets - width / 2, meets + width / 2];
        gaps[side] = gap;
        const [a, b] = bridge.map((at) => fromEdge(context, side, at, landing.depth - 0.05));
        const [d, c] = gap.map((at) => fromEdge(context, side, at, inset + 0.05));
        layDeck(context, [a, b, c, d], girder.bridge);
        addEdgeGuard(context, a, d, deckTop, wall);
        addEdgeGuard(context, b, c, deckTop, wall);
    }
    context.placement.reserve(whole);
    return { gaps, landings };
};

/** The wall round a hub, but for the `gaps` its bridges come in by. */
const guardHub = (context: ChunkContext, half: number, gaps: Partial<Record<Side, Vec2>>): void => {
    const { size } = context;
    const inset = size / 2 - half;
    for (const side of sides) {
        const gap = gaps[side];
        for (const [from, to] of outsideOf([inset, size - inset], gap ? [gap] : []))
            if (to - from > 0.05)
                addEdgeGuard(
                    context,
                    fromEdge(context, side, from, inset),
                    fromEdge(context, side, to, inset),
                    deckTop,
                    wall,
                );
    }
};

/**
 * Bridges from every way in meeting on the head of a great pier. The structure stands all round, as far up, as far down and as far
 * ahead as there is anything to see.
 */
const buildCrossing = (context: ChunkContext): void => {
    const { size } = context;
    const { gaps, landings } = layBridges(context, { half: platformHalf, width: bridgeWidth });
    layPlatform(context, gaps);
    raiseFrame(context, landings);
    context.addSight([size / 2, size / 2], 3, 'wondrous');
};

const endlessCrossing: Archetype = {
    zone: 'megastructure',
    label: 'Crossing without end',
    weight: 1,
    takesStairs: false,
    windingStairs: false,
    holdsOddities: false,
    worksWalls: true,
    build: (context) => {
        buildCrossing(context);
    },
};

/** The brink: how far in from the open side the floor ends, and the walk out over the drop, its stem and its head. */
const brinkShape = { lip: 8, jetty: { width: 2, end: 1.7, head: 3.4, headDepth: 1.9 } } as const;
const { lip, jetty } = brinkShape;
/** How deep the head of the walk and its stem meet. */
const neck = jetty.end + jetty.headDepth;

/** A brink as it is laid: the side it opens on, and how the sides beside that run past the lip and along the floor. */
type BrinkSite = {
    context: ChunkContext;
    open: Side;
    flanks: readonly [Side, Side];
    past: Vec2;
    hall: Vec2;
    isLow: boolean;
};

const brinkSite = (context: ChunkContext, open: Side): BrinkSite => {
    const { size } = context;
    // A side is measured one way along it, so which end of a flank lies past the lip goes by where the open side is.
    const isLow = open === 'n' || open === 'w';
    return {
        context,
        open,
        flanks: endSides[open],
        isLow,
        past: isLow ? [0, lip] : [size - lip, size],
        hall: isLow ? [lip, size] : [0, size - lip],
    };
};

const railFrom = ({ context, open }: BrinkSite, a: Vec2, b: Vec2): void =>
    addEdgeGuard(context, fromEdge(context, open, ...a), fromEdge(context, open, ...b), deckTop, wall);

/** A way in over the drop: a gate, and a ledge that leads from it round to the floor. */
const ledgeFrom = ({ context, isLow }: BrinkSite, side: Side, doorway: Vec2): void => {
    const { size } = context;
    raiseGate(context, side);
    const far = isLow ? Math.max(0, doorway[0] - 0.5) : Math.min(size, doorway[1] + 0.5);
    const edge = isLow ? lip : size - lip;
    const near = isLow ? edge + 0.05 : edge - 0.05;
    const along: Vec2 = [Math.min(far, near), Math.max(far, near)];
    layDeck(context, rectCorners(rectFromEdge(context, side, along, [0, landing.depth])), girder.landing);
    corbelUnder(context, side, along);
    const rail = (a: Vec2, b: Vec2) =>
        addEdgeGuard(context, fromEdge(context, side, ...a), fromEdge(context, side, ...b), deckTop, wall);
    rail([far, landing.depth], [edge, landing.depth]);
    rail([far, gateTower.depth], [far, landing.depth]);
};

/** A side beside the open one: the view past the lip, a pier where the wall begins, and the cells in the wall over the floor. */
const raiseFlank = (site: BrinkSite, side: Side): { hasLedge: boolean } => {
    const { context, isLow, past, hall } = site;
    const { size, mesh, ceilingHeight } = context;
    openRound(context, side, past);
    const doorway = openSpanOf(context.info.edges[side].shape);
    if (doorway && doorway[0] < past[1] && doorway[1] > past[0]) {
        ledgeFrom(site, side, doorway);
        return { hasLedge: true };
    }
    const at: Vec2 = isLow ? [lip - 0.3, lip + 1.1] : [size - lip - 1.1, size - lip + 0.3];
    const pier = rectFromEdge(context, side, at, [0, 1.3]);
    if (!doorway || doorway[1] < at[0] - 0.3 || doorway[0] > at[1] + 0.3) {
        context.placement.reserve(pier);
        mesh.box('megaConcrete', [pier.x0, -reach, pier.z0], [pier.x1, reach, pier.z1], ['top', 'bottom']);
        context.addBoxCollider(pier);
    }
    const foot = doorway ? edgeOpeningTop(context, side) + 1 : 4.4;
    cellFace(context, faceFromEdge(context, side, hall, 0.06), [foot, ceilingHeight - 12], 0.14);
    return { hasLedge: false };
};

/** The face of the structure the hall is a hole in: down from its floor and up from its roof, past seeing. */
const raiseCliff = ({ context, open }: BrinkSite): void => {
    const { size, mesh, random, ceilingHeight } = context;
    const [inX, inZ] = inwardOf[open];
    const face: Face = {
        at: (along, height, out) => {
            const [x, z] = fromEdge(context, open, along, lip - out);
            return [x, height, z];
        },
        normal: [-inX, 0, -inZ],
        length: size,
    };
    for (const [bottom, top] of [
        [-reach, 0],
        [ceilingHeight, reach],
    ])
        mesh.quad(
            'megaPanel',
            [face.at(0, bottom, 0), face.at(size, bottom, 0), face.at(size, top, 0), face.at(0, top, 0)],
            face.normal,
        );
    windowFace(context, face, [-2.4, -40], random.range(0.05, 0.1), 1.2);
    lightsGoingDown(context, face, [-42, 6 - reach], 'cliff');
    dressFace(context, face, [ceilingHeight + 1, ceilingHeight + 40], { part: 'cliff', share: 0.2 });
    for (const [bottom, top, back, out] of [
        [-0.9, -0.02, 0, 0.35],
        [ceilingHeight - 1.4, ceilingHeight + 0.6, -0.9, 0.5],
    ]) {
        mesh.box('megaConcrete', face.at(0, bottom, back), face.at(size, top, out));
        mesh.box('lightSeam', face.at(0, bottom - 0.07, out - 0.2), face.at(size, bottom, out - 0.1));
    }
};

/** The walk out over the drop, `middle` along the open side: a stem, a head a little wider, a bench to sit on, and a lamp where it sets out. */
const layWalk = (site: BrinkSite, middle: number): Vec2 => {
    const { context, open } = site;
    const { mesh } = context;
    const stem: Vec2 = [middle - jetty.width / 2, middle + jetty.width / 2];
    const head: Vec2 = [middle - jetty.head / 2, middle + jetty.head / 2];
    layDeck(context, rectCorners(rectFromEdge(context, open, stem, [neck - 0.02, lip + 0.05])), 1.2);
    layDeck(context, rectCorners(rectFromEdge(context, open, head, [jetty.end, neck])), 0.9);
    // It is cast out from the face behind it, deepest where it leaves that, and steps up as it goes.
    for (const [from, deep] of [
        [jetty.end + 1.1, 1.6],
        [neck, 2.9],
        [neck + 1.6, 4.6],
        [neck + 3.1, 6.8],
    ]) {
        const fin = rectFromEdge(context, open, [stem[0] + 0.3, stem[1] - 0.3], [from, lip + 0.05]);
        mesh.box('megaConcrete', [fin.x0, -deep, fin.z0], [fin.x1, -0.6, fin.z1], ['top']);
    }
    for (const at of stem) railFrom(site, [at, neck], [at, lip]);
    for (const at of head) railFrom(site, [at, jetty.end], [at, neck]);
    railFrom(site, [head[0], neck], [stem[0], neck]);
    railFrom(site, [stem[1], neck], [head[1], neck]);
    railFrom(site, [head[0], jetty.end], [head[1], jetty.end]);

    const bench = rectFromEdge(context, open, [head[0] + 0.1, head[0] + 1.5], [jetty.end + 0.75, jetty.end + 1.25]);
    mesh.box('megaPaleConcrete', [bench.x0, deckTop, bench.z0], [bench.x1, 0.47, bench.z1], ['bottom']);
    context.addBoxCollider(bench, { top: 0.45 });
    const [inX, inZ] = inwardOf[open];
    context.withFrame({ position: rectCenter(bench), turns: turnsToward([-inX, -inZ]) }, () =>
        context.addSeat([0, 0.47, 0], { span: 0.4, backless: true }),
    );
    standLamp(context, fromEdge(context, open, stem[1] + 0.75, lip + 0.9));
    return stem;
};

/**
 * A hall whose far half has gone: the floor ends at a lip, and past it there is no wall, no roof and no ground, only the
 * structure going on. A walk runs out over the drop to a bench at its end, facing nothing.
 */
const buildBrink = (site: BrinkSite): void => {
    const { context, open, flanks } = site;
    const { size, random, ceilingHeight } = context;
    const drop = rectFromEdge(context, open, [0, size], [0, lip]);
    context.floorHoles.push(drop);
    context.ceilingHoles.push(drop);
    context.placement.reserve(drop);

    openView(context, open, [[0, size]]);
    const [from, to] = flanks.map((side) => (raiseFlank(site, side).hasLedge ? landing.depth : 0));
    raiseCliff(site);
    const middle = clamp(size / 2 + random.range(-1.6, 1.6), 5, size - 5);
    const stem = layWalk(site, middle);
    for (const [start, end] of outsideOf([from, size - to], [stem])) railFrom(site, [start, lip], [end, lip]);

    const back = oppositeSide[open];
    const face = faceFromEdge(context, back, [0, size], 0.06);
    const foot = context.edgeKind(back) === 'wall' ? 4.4 : edgeOpeningTop(context, back) + 1;
    cellFace(context, face, [foot, 17], 0.14);
    dressFace(context, face, [18, ceilingHeight - 2], { part: 'back' });

    for (const [depth, height] of [
        [size - 3.4, 4.2],
        [lip + 2.4, 3.8],
    ]) {
        const [x, z] = fromEdge(context, open, random.range(3, size - 3), depth);
        coldBulb(context, [x, height, z], ceilingHeight, { candela: 9, neverDead: true });
    }
    leftBehind(context);
    context.addSight(fromEdge(context, open, middle, jetty.end), 3, 'wondrous');
};

const brink: Archetype = {
    zone: 'megastructure',
    label: 'The brink',
    weight: 1.5,
    takesStairs: false,
    windingStairs: false,
    holdsOddities: false,
    worksWalls: true,
    build: (context) => {
        const closed = solidSides(context);
        // With a way in on every side there is nowhere for a hall to end, and bridges cross from all four.
        if (!closed.length) buildCrossing(context);
        else buildBrink(brinkSite(context, context.random.pick(closed)));
    },
};

/** The walk of a causeway: how wide it is, and every how many metres down its piers are bound. */
const causewayShape = { width: causewayWalk.width, collars: [9, 15] } as const;

/** A pier of a causeway, as broad as the walk is and far deeper, out of sight below. */
const raisePier = (context: ChunkContext, isAlongX: boolean): void => {
    const { size, mesh, random } = context;
    const rectOfPier = (along: number, across: number): Rect =>
        isAlongX ? rectAround([size / 2, size / 2], along, across) : rectAround([size / 2, size / 2], across, along);
    const body = rectOfPier(1.1, causewayShape.width / 2 + 0.35);
    mesh.box('megaConcrete', [body.x0, -reach, body.z0], [body.x1, -girder.bridge + 0.3, body.z1], ['bottom']);
    const head = rectOfPier(2, causewayShape.width / 2 + 0.55);
    mesh.box('megaPanel', [head.x0, -girder.bridge - 1.1, head.z0], [head.x1, -girder.bridge + 0.1, head.z1]);
    for (let y = -girder.bridge - 8; y > -reach; y -= random.range(...causewayShape.collars)) {
        const collar = rectOfPier(1.3, causewayShape.width / 2 + 0.55);
        mesh.box('megaPanel', [collar.x0, y - 0.9, collar.z0], [collar.x1, y, collar.z1]);
    }
};

/** A lamp on a bracket over the wall of a walk, which has been left on. */
const hangLamp = (context: ChunkContext, isAlongX: boolean): void => {
    const { size, mesh } = context;
    const out = causewayShape.width / 2 + 0.1;
    const at = (across: number): Vec2 => (isAlongX ? [size / 2, size / 2 + across] : [size / 2 + across, size / 2]);
    const post = rectAround(at(out), 0.09);
    mesh.box('megaConcrete', [post.x0, -0.4, post.z0], [post.x1, causewayLamp, post.z1], ['bottom']);
    const [from, to] = [at(out), at(out - 0.75)];
    const arm = unionRect(rectAround(from, 0.06), rectAround(to, 0.06));
    mesh.box('megaConcrete', [arm.x0, causewayLamp - 0.12, arm.z0], [arm.x1, causewayLamp, arm.z1]);
    const [x, z] = to;
    addGlow(context, 'whiteBlock', { lightPosition: [x, causewayLamp - 0.45, z], candela: 7 }, (slot) =>
        mesh.box(slot, [x - 0.11, causewayLamp - 0.24, z - 0.11], [x + 0.11, causewayLamp - 0.12, z + 0.11], ['top']),
    );
};

/** One walk out over the drop, on through room after room of the same, with a lamp to each and a pier under every other. */
const buildCauseway = (context: ChunkContext): void => {
    const { size, random, info } = context;
    const half = causewayShape.width / 2;
    const middle: Vec2 = [size / 2, size / 2];
    const { gaps } = layBridges(context, { half, width: causewayShape.width, opensOn: 'gates' });
    layDeck(context, rectCorners(rectAround(middle, half)), girder.bridge);
    guardHub(context, half, gaps);

    const isAlongX = !!gaps.w || !!gaps.e;
    const { x, z } = info.coordinates;
    if ((isAlongX ? x : z) % 2 === 0) raisePier(context, isAlongX);
    hangLamp(context, isAlongX);
    // The joints of it, which are the only thing that tells how far anyone has come.
    for (const along of [2, 6, 10, 14]) {
        const [from, to]: [Vec2, Vec2] = isAlongX
            ? [
                  [along, size / 2 - half + 0.2],
                  [along + 0.05, size / 2 + half - 0.2],
              ]
            : [
                  [size / 2 - half + 0.2, along],
                  [size / 2 + half - 0.2, along + 0.05],
              ];
        const isLaid = isAlongX ? (along < size / 2 ? gaps.w : gaps.e) : along < size / 2 ? gaps.n : gaps.s;
        if (isLaid) context.mesh.level('megaPanel', rectBetween(from, to), deckTop + 0.004);
    }
    if (random.chance(0.35)) context.addSight(middle, 3, 'wondrous');
};

const causeway: Archetype = {
    zone: 'megastructure',
    label: 'Causeway',
    weight: 0,
    takesStairs: false,
    windingStairs: false,
    holdsOddities: false,
    worksWalls: true,
    build: (context) => {
        buildCauseway(context);
    },
};

export const megastructureEndlessArchetypes = { endlessCrossing, brink, causeway } satisfies Record<string, Archetype>;
