import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { addVendingMachine, addWheelieBin } from '../../construction/props/cityProps';
import { addWires } from '../../construction/props/outdoorProps';
import {
    addAirConditioner,
    addPipeRiser,
    addSteamVent,
    faceBox,
    facePoint,
    faceQuad,
} from '../../construction/props/sprawlProps';
import { rectAround, rectCenter, rectOf, rectsOverlap, subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { alikeInWing, facingInto } from './cityRecipes';
import {
    addMass,
    alongOfRect,
    bandRect,
    type Elevation,
    faceOfRect,
    layDecks,
    neonLine,
    plainWindows,
    scatterSigns,
    shopsAlong,
    soffitLamp,
    takeSpot,
    wetStreet,
} from './megablockKit';
import { railing } from './megastructureParts';
import { mouthAcross } from './recipes';

/** How high the gallery round a court hangs, and the width of the stair that climbs to it. */
const galleryHeight = 4.3;
const stairWidth = 1.2;
const legLength = flightLength(galleryHeight / 2);

/** The floor between the blocks: the lanes, each a run of straight legs to the hub, and the court they meet in. */
type Ways = { legs: Rect[]; mouths: Rect[]; court?: Rect };

/** The legs of a lane of `width` from the edge at `side` to `hub`, turning once or twice on its way. */
const laneFrom = (context: ChunkContext, side: Side, at: number, hub: Vec2, width: number): Rect[] => {
    const { random, size } = context;
    const alongX = side === 'n' || side === 's';
    const [hubAlong, hubAcross] = alongX ? hub : [hub[1], hub[0]];
    const hubDepth = side === 'n' || side === 'w' ? hubAcross : size - hubAcross;
    const half = width / 2;
    const leg = (along: Vec2, [from, to]: Vec2): Rect => {
        const band = bandRect(side, along, to, size);
        return side === 'n'
            ? { ...band, z0: from }
            : side === 's'
              ? { ...band, z1: size - from }
              : side === 'w'
                ? { ...band, x0: from }
                : { ...band, x1: size - from };
    };
    const turn = random.chance(0.45) ? hubDepth : random.range(3.2, Math.max(3.3, hubDepth - width));
    const legs = [
        leg([at - half, at + half], [0, turn + half]),
        leg([Math.min(at, hubAlong) - half, Math.max(at, hubAlong) + half], [turn - half, turn + half]),
    ];
    if (turn < hubDepth) legs.push(leg([hubAlong - half, hubAlong + half], [turn - half, hubDepth + half]));
    return legs;
};

/** Lays the lanes from every opening to one hub, and most often a court about it. */
const layWays = (context: ChunkContext): Ways => {
    const { random, size } = context;
    const hub: Vec2 = [random.range(5.8, 10.2), random.range(5.8, 10.2)];
    const width = random.range(2.5, 3.1);
    const ways: Ways = { legs: [rectAround(hub, width / 2)], mouths: [] };
    for (const side of sides) {
        const { shape } = context.info.edges[side];
        const span = openSpanOf(shape);
        if (!span) continue;

        const [from, to] = shape.kind === 'open' ? mouthAcross(context, side) : span;
        const at = (from + to) / 2;
        ways.legs.push(...laneFrom(context, side, at, hub, width));
        if (shape.kind !== 'open')
            ways.mouths.push(bandRect(side, [Math.max(0, span[0] - 0.3), Math.min(size, span[1] + 0.3)], 2.5, size));
    }
    if (random.chance(0.75)) ways.court = rectAround(hub, random.range(3.2, 3.5));
    return ways;
};

/** The parts of the wall of `rect` towards `side` that stand along one of `floors`. */
const facingFloor = (rect: Rect, side: Side, floors: readonly Rect[]): Vec2[] => {
    const line = { n: rect.z0, s: rect.z1, w: rect.x0, e: rect.x1 }[side];
    const [from, to] = alongOfRect(rect, side);
    return floors.flatMap((floor) => {
        const [near, far] = side === 'n' || side === 's' ? [floor.z0, floor.z1] : [floor.x0, floor.x1];
        const touches =
            side === 'n' || side === 'w'
                ? near < line - 0.05 && far > line - 0.01
                : far > line + 0.05 && near < line + 0.01;
        const [a, b] = alongOfRect(floor, side);
        const part: Vec2 = [Math.max(from, a), Math.min(to, b)];
        return touches && part[1] - part[0] > 0.02 ? [part] : [];
    });
};

/** Joins the elevations that carry on from one another along the same wall. */
const joinElevations = (elevations: readonly Elevation[]): Elevation[] => {
    const joined: Elevation[] = [];
    const sorted = [...elevations].sort((a, b) => a.along[0] - b.along[0]);
    for (const elevation of sorted) {
        const { face, along, height } = elevation;
        const before = joined.find(
            (other) =>
                other.face.side === face.side &&
                Math.abs(other.face.depth - face.depth) < 0.01 &&
                other.height === height &&
                other.along[1] >= along[0] - 0.01,
        );
        if (before) before.along = [before.along[0], Math.max(before.along[1], along[1])];
        else joined.push({ ...elevation });
    }
    return joined.filter(({ along: [from, to] }) => to - from > 0.7);
};

type Blocks = { masses: Rect[]; elevations: Elevation[] };

/** Fills everything between the lanes with blocks, one height to each quarter about the hub. */
const fillBlocks = (context: ChunkContext, { legs, mouths, court }: Ways): Blocks => {
    const { random, size } = context;
    const floors = [...legs, ...mouths, ...(court ? [court] : [])];
    const hub = rectCenter(legs[0]);
    const tops = [0, 1, 2, 3].map(() => random.range(17, 38));
    const masses = subtractRects(rectOf(0, 0, size, size), floors);
    const elevations: Elevation[] = [];
    for (const rect of masses) {
        const [x, z] = rectCenter(rect);
        const top = tops[(x > hub[0] ? 1 : 0) + (z > hub[1] ? 2 : 0)];
        addMass(context, rect, top);
        context.addBoxCollider(rect);
        context.placement.reserve(rect);
        for (const side of sides) {
            const face = faceOfRect(rect, side, size);
            for (const along of facingFloor(rect, side, floors)) elevations.push({ face, along, height: top });
            const outer = { n: rect.z0 < 0.01, s: rect.z1 > size - 0.01, w: rect.x0 < 0.01, e: rect.x1 > size - 0.01 };
            if (outer[side] && context.info.edges[side].shape.kind === 'open')
                plainWindows(context, face, alongOfRect(rect, side), [4, top], 0.22);
        }
    }
    for (const side of sides) if (context.info.edges[side].shape.kind !== 'open') context.builtOver.add(side);
    return { masses, elevations: joinElevations(elevations) };
};

/** Storeys built over the first stretch of some lanes, so the way in goes under them. */
const buildOver = (context: ChunkContext, { legs, court }: Ways): void => {
    const { random, size, mesh } = context;
    const inner = rectOf(2.6, 2.6, size - 2.6, size - 2.6);
    let built = 0;
    for (const leg of legs.slice(1)) {
        const [width, depth] = [leg.x1 - leg.x0, leg.z1 - leg.z0];
        if (built > 2 || Math.max(width, depth) < 4.4 || random.chance(0.45)) continue;

        const length = random.range(2, 3.4);
        const lengthways = depth > width;
        const start = random.range(0.4, Math.max(width, depth) - length - 0.4);
        const rect = lengthways
            ? rectOf(leg.x0, leg.z0 + start, leg.x1, leg.z0 + start + length)
            : rectOf(leg.x0 + start, leg.z0, leg.x0 + start + length, leg.z1);
        if (court && rectsOverlap(rect, court)) continue;

        built++;
        const [base, top] = [random.range(4.4, 6.4), random.range(9, 16)];
        mesh.box('blockPanel', [rect.x0, base, rect.z0], [rect.x1, top, rect.z1]);
        for (const side of lengthways ? (['n', 's'] as const) : (['w', 'e'] as const)) {
            const [face, along] = [faceOfRect(rect, side, size), alongOfRect(rect, side)];
            plainWindows(context, face, [along[0] + 0.2, along[1] - 0.2], [base, top], 0.5);
            neonLine(context, face, [along[0], base + 0.05], [along[1], base + 0.05]);
        }
        const middle = rectCenter(rect);
        if (rectsOverlap(rectAround(middle, 0.1), inner)) soffitLamp(context, middle, base, 7);
    }
};

/** Rooms hung out over the lanes on brackets, boxes on the wall, wires from wall to wall and washing on some. */
const hangOut = (context: ChunkContext, elevations: readonly Elevation[], reach: number): void => {
    const { random, mesh } = context;
    for (let room = random.integer(5, 8); room > 0; room--) {
        const { face, along, height } = random.pick(elevations);
        const width = random.range(1.3, 2.4);
        if (along[1] - along[0] < width + 0.2) continue;

        const from = random.range(along[0], along[1] - width);
        const base = random.range(5, Math.min(14, height - 4));
        if (!takeSpot(context, face, [from, from + width], [base, base + 2.3])) continue;

        const out = random.range(0.5, 0.95);
        const skin = random.pick(['metalRust', 'blockPanel', 'metalPaint', 'darkPaint'] as const);
        faceBox(context, skin, face, [from, from + width], [base, base + 2.3], [0, out], [face.side]);
        const pane = random.weighted({ shopAmber: 3, shopTeal: 1, shopRose: 1, darkWindow: 2 });
        const front = { ...face, depth: face.depth + out };
        faceQuad(context, pane, front, [from + 0.2, from + width - 0.2], [base + 0.7, base + 1.8], 0.012);
        for (let bar = 1; bar < 4; bar++) {
            const at = from + 0.2 + ((width - 0.4) * bar) / 4;
            faceQuad(context, 'darkPaint', front, [at - 0.02, at + 0.02], [base + 0.7, base + 1.8], 0.02);
        }
    }
    for (let wire = random.integer(6, 10); wire > 0; wire--) {
        const { face, along, height } = random.pick(elevations);
        const at = random.range(along[0], along[1]);
        const y = random.range(4.2, Math.min(15, height - 1));
        const [from, to] = [facePoint(face, at, y), facePoint(face, at, y + random.range(-0.5, 0.5), reach)];
        addWires(context, [from], [to], random.range(0.2, 0.5));
        if (random.chance(0.6)) continue;

        // Washing pegged along the wire, flat cloths seen from both sides.
        const cloth = random.pick(['plasticRed', 'plasticYellow', 'metalPaint', 'concrete'] as const);
        for (let off = 0.5; off < reach - 0.7; off += 0.75)
            mesh.box(cloth, facePoint(face, at - 0.01, y - 1.1, off), facePoint(face, at + 0.01, y - 0.35, off + 0.5));
    }
    for (let unit = 0; unit < 6; unit++) {
        const { face, along, height } = random.pick(elevations);
        if (along[1] - along[0] < 1.8) continue;

        const at = random.range(along[0] + 0.7, along[1] - 0.7);
        if (random.chance(0.35)) addPipeRiser(context, face, at, random.range(7, height - 2));
        else {
            const y = random.range(4.3, 12);
            if (takeSpot(context, face, [at - 0.6, at + 0.6], [y - 0.2, y + 0.9]))
                addAirConditioner(context, face, at, y);
        }
    }
};

/** The same bins or the same vending machines along the feet of the walls, one kind to a wing, every lane left clear. */
const lineWalls = (context: ChunkContext, elevations: readonly Elevation[]): void => {
    const kind = wingRandom(context.info, 'laneWalls').weighted({ nothing: 1.5, bins: 1.2, machines: 1.5 });
    if (kind === 'nothing') return;

    let placed = 0;
    for (const { face, along } of elevations)
        for (let at = along[0] + 0.8; at <= along[1] - 0.8 && placed < 9; at += 1.3) {
            const [x, , z] = facePoint(face, at, 0, 0.55);
            if (!context.placement.claim(rectAround([x, z], 0.45))) continue;

            const placement = { position: [x, z] as Vec2, turns: facingInto(face.side) };
            placed++;
            alikeInWing(context, kind, () => {
                if (kind === 'bins') addWheelieBin(context, placement, { standing: true });
                else addVendingMachine(context, placement);
            });
        }
};

/**
 * A stair up two walls of the court to a gallery round the other two, in whichever corner no lane comes in.
 * Returns whether one was found.
 */
const climbCourt = (context: ChunkContext, court: Rect, { legs }: Ways, masses: readonly Rect[]): boolean => {
    const { random } = context;
    const extent = court.x1 - court.x0;
    const corners = random.shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const corner of corners) {
        const point = (p: number, q: number): Vec2 => {
            const [a, b] = corner & 4 ? [q, p] : [p, q];
            return [corner & 1 ? court.x1 - a : court.x0 + a, corner & 2 ? court.z1 - b : court.z0 + b];
        };
        const rect = (p: Vec2, q: Vec2): Rect => {
            const [a, b] = [point(p[0], q[0]), point(p[1], q[1])];
            return rectOf(a[0], a[1], b[0], b[1]);
        };
        const top = stairWidth + legLength;
        const [first, second] = [rect([0, stairWidth], [0, top + 0.5]), rect([0, top - 0.9], [0, stairWidth])];
        if (legs.some((leg) => rectsOverlap(leg, first) || rectsOverlap(leg, second))) continue;

        const half = galleryHeight / 2;
        const middle = stairWidth / 2;
        const climb = (start: Vec2, end: Vec2, from: number) =>
            addFlight(context, {
                start,
                heading: Math.atan2(end[1] - start[1], end[0] - start[0]),
                width: stairWidth,
                from,
                to: from + half,
                material: 'blockConcrete',
                sideMaterial: 'metalDark',
                support: from ? { kind: 'floating' } : { kind: 'solid', base: 0 },
                left: railing,
                right: railing,
            });
        climb(point(middle, top), point(middle, stairWidth), 0);
        climb(point(stairWidth, middle), point(top, middle), half);
        const heads = [
            rect([0, stairWidth], [stairWidth, stairWidth + 0.2]),
            rect([stairWidth, stairWidth + 0.2], [0, stairWidth]),
        ];
        layDecks(context, half, [rect([0, stairWidth], [0, stairWidth])], [...masses, ...heads]);
        const gallery = [rect([top, extent], [0, extent]), rect([0, top], [extent - 1.3, extent])];
        layDecks(context, galleryHeight, gallery, [...masses, rect([top - 0.2, top], [0, stairWidth])]);
        soffitLamp(context, rectCenter(gallery[0]), galleryHeight - 0.32);
        return true;
    }
    return false;
};

/**
 * Lanes a few steps wide cut through solid blocks, crooked from every way in to the court they meet in:
 * small shops along their feet, abstract signs over one another up the walls, storeys built across
 * overhead, rooms and washing hung out over the way, and in the court a stair to a gallery of more shops.
 */
const neonLanes: Archetype = {
    zone: 'megablock',
    label: 'Neon lanes',
    weight: 9,
    blockPlace: 'lanes',
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const ways = layWays(context);
        const { masses, elevations } = fillBlocks(context, ways);
        const { court } = ways;
        const climbs = !!court && climbCourt(context, court, ways, masses);
        for (const elevation of elevations) {
            const [from, to] = elevation.along;
            const inset: Vec2 = [from + 0.12, to - 0.12];
            if (random.chance(0.8)) shopsAlong(context, { ...elevation, along: inset });
            const [x, , z] = facePoint(elevation.face, (from + to) / 2, 0, 0.5);
            const inCourt = court && rectsOverlap(rectAround([x, z], 0.05), court);
            const gallery = climbs && inCourt;
            if (gallery) shopsAlong(context, { ...elevation, along: inset }, galleryHeight);
            plainWindows(context, elevation.face, inset, [gallery ? galleryHeight * 2 : 4.4, elevation.height], 0.3);
        }
        buildOver(context, ways);
        const width = ways.legs[0].x1 - ways.legs[0].x0;
        scatterSigns(context, elevations, random.integer(9, 13), [3, 13]);
        hangOut(context, elevations, width);
        for (const leg of ways.legs)
            context.placement.reserve(
                leg.x1 - leg.x0 > leg.z1 - leg.z0
                    ? rectOf(leg.x0, rectCenter(leg)[1] - 0.45, leg.x1, rectCenter(leg)[1] + 0.45)
                    : rectOf(rectCenter(leg)[0] - 0.45, leg.z0, rectCenter(leg)[0] + 0.45, leg.z1),
            );
        lineWalls(context, elevations);
        if (court) {
            const vent: Vec2 = [court.x0 + random.range(1.5, 5), court.z0 + random.range(1.5, 5)];
            if (context.placement.claim(rectAround(vent, 0.5))) addSteamVent(context, vent);
        }
        wetStreet(context, 0, random.integer(4, 7));
    },
};

export const megablockLanes = { neonLanes } satisfies Record<string, Archetype>;
