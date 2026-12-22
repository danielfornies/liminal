import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { type Descent, shaftDescent } from '../../construction/elements/descent';
import { type RaisedOpening, raisedOpenings, wallFrame } from '../../construction/elements/levels';
import { addPathGuard, addSlab, arcPath, type GuardOptions, polar } from '../../construction/elements/organic';
import { addCorkscrewSlide, addSlide, type SlideOptions } from '../../construction/elements/slides';
import { addFlight, addSpiralStair, type FlightOptions, flightLength } from '../../construction/elements/stairs';
import { traceField, type WayField, wallNormal } from '../../construction/elements/sweep';
import { signedArea } from '../../construction/MeshBatcher';
import { addGrassTuft } from '../../construction/props/groundCover';
import {
    addArchway,
    addGateOfLight,
    addOrbLamp,
    addRainbow,
    addWhiteBench,
    type SkyGlow,
    skyGlows,
} from '../../construction/props/heavenProps';
import { addBlossomTree } from '../../construction/props/sacredProps';
import { buildLandBelow } from '../../construction/shell';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf, closestOnSegment, distanceBetween, pointInPolygon } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectContains, rectsOverlap } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides, type ZoneId } from '../../types/world';
import { type StairLook, stairLookFor } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { crossingOf, turnsToward } from './recipes';

/**
 * Above the Clouds: the floor gives way, and ways of white stone, or now and then of glass, cross the air on
 * railed slabs, in long straights and long sweeping curves from opening to opening, meeting on a round
 * terrace where three or more come together. A sea of cloud lies over the flower hills far below
 * (`Atmosphere.cloudSea`), so the ways, climbing from the hills, pass under it, up through it and out over it.
 * They climb by straight stairs, each with a straight slide beside it for coming back down. Hell on earth
 * (`fallenSky`) is built of the same ways under a dark sky, its lamps and gates burning red.
 */

/** Whether a zone is one of the ways over the clouds, fair or fallen into hell on earth. */
const isSkyway = (zone: ZoneId): boolean => zone === 'skyway' || zone === 'fallenSky';

/** Whether the room is of hell on earth. */
const fallen = (context: ChunkContext): boolean => context.info.record.zone === 'fallenSky';

/** The glow of the room's lamps and gates: warm over the fair ways, blood red over the fallen. */
const glowOf = (context: ChunkContext): SkyGlow => (fallen(context) ? skyGlows.fallen : skyGlows.fair);

/** Half the width of a way over the clouds. */
const wayHalf = 1.1;
/** The spiral stairs': the radius of their pole, and the width of their steps. */
const pole = 0.3;
const stairWidth = 1.5;
const spiralReach = pole + stairWidth;
/** The radius the spirals are walked round, along the middle of their steps. */
const walkingLine = pole + stairWidth / 2;
/** The ring of terrace round a spiral, walked round to its foot. */
const padRing = 1.2;
/** The least a spiral climbs in each turn, so the turn above clears a head. */
const risePerTurn = 2.7;
/** The round terrace where three ways or more meet, unless the room asks for a larger one. */
const hubRadius = 2.2;
/** How far past a mouth a way's line runs on, so it crosses the border square. */
const runOn = 1.2;
const landStep = 2;
const slabThickness = 0.5;
/**
 * How far the ways swing from side to side of the rooms they run through, and over what length a swing
 * runs, in metres: a way runs on through a line of rooms in curves several rooms long.
 */
const swing = { amplitude: 4.2, wavelength: 60 } as const;
/** The depths a straight stair's treads may take, deepest first: a long climb squeezes them a little. */
const treads = [0.3, 0.28, 0.26] as const;
/** How far a straight stair's landing reaches into the room from its opening. */
const landingDepth = 1.5;
/** The least floor left beyond a straight stair's foot, for a way to come round to it. */
const footRoom = 2.6;
/** The slide beside each straight stair: the width of its bed, and the gap between it and the stair. */
const slide = { width: 0.9, gap: 0.16, wall: 0.08 } as const;
/**
 * The odds that a plain way over the clouds is floored with glass, how thick the glass is, how long each pane
 * runs along the way and how wide the white joint between two panes is.
 */
const glass = { odds: 0.35, thickness: 0.12, paneMeters: 1.6, jointWidth: 0.06 } as const;
/** How high the stairway to heaven may climb, and how deep its landing at the top is. */
const stairway = { highest: 12, landing: 2.2 } as const;
/** How much headroom over a way lets it pass under a stair. */
const headroom = 2.5;

/** An opening at the floor, where across it the way meets it, and the way the way runs there, heading out. */
type Mouth = { side: Side; along: number; half: number; heading: number };

/** A round piece of terrace. */
type Disc = { center: Vec2; radius: number };

/**
 * Where a way ends at the floor, the way it runs on there and its half width: out over the border at a
 * mouth, or up the flight whose foot it `stops` square at.
 */
type WayEnd = { point: Vec2; heading: number; half: number; stops: boolean };

/** A way across the air: its middle line, its half width at its two ends, and the lines it stops square at. */
type Ribbon = { path: Vec2[]; halves: Vec2; cuts: { point: Vec2; heading: number }[] };

/**
 * A way up from the floor: a straight stair from a way's end, the floor it stands on too low to walk under
 * (`ground`); or, where a climb is too tall for a straight stair to fit, a spiral standing on a round
 * terrace, its bridge high in the air (`aloft`).
 */
type Climb =
    | { kind: 'flight'; end: WayEnd; ground: Rect; build: () => void }
    | { kind: 'spiral'; center: Vec2; aloft: Rect; build: () => void };

type Spiral = Extract<Climb, { kind: 'spiral' }>;
type Flight = Extract<Climb, { kind: 'flight' }>;

/** A room's ways over the clouds: where they meet, if anywhere, its ways, its climbs and what stands on it. */
type Ways = { hub?: Disc; ribbons: Ribbon[]; climbs: Climb[]; look: StairLook; spots: Rect[] };

/**
 * What a room over the clouds asks of its ways: a round terrace that large, a stairway up into the sky
 * (`heavenward`), whether they are floored with glass, and a slide winding down from the terrace into hell
 * (`chute`).
 */
type WayOptions = { hub?: number; heavenward?: true; glass?: true; chute?: true };

/** The way out of the room at `side`, as an angle on the floor plane. */
const outwardOf = (side: Side): number => wallFrame(side).heading + Math.PI;

/**
 * Where the way between two rooms over the clouds crosses their border, and the way it runs there heading
 * out, on a slow swing from side to side that every room along one line of the world shares: so the way
 * runs on from room to room in long curves. Both rooms find the same.
 */
const swingAt = (context: ChunkContext, side: Side): { along: number; heading: number } => {
    const { size } = context;
    const { worldSeed, coordinates } = context.info;
    // A way across the north and south sides runs along z, down a column of rooms; across the others, a row.
    const lengthwise = side === 'n' || side === 's';
    const outward = side === 'n' || side === 'w' ? -1 : 1;
    const own = lengthwise ? coordinates.z : coordinates.x;
    const at = (own + (outward > 0 ? 1 : 0)) * size;
    const seed = hash(
        worldSeed,
        'sky swing',
        lengthwise ? 'column' : 'row',
        lengthwise ? coordinates.x : coordinates.z,
    );
    const offset = (t: number) => swing.amplitude * valueNoise(t / swing.wavelength, 0.5, seed);
    const along = clamp(size / 2 + offset(at), 3, size - 3);
    const slope = offset(at + 0.5) - offset(at - 0.5);
    const [dx, dz] = lengthwise ? [slope * outward, outward] : [outward, slope * outward];
    return { along, heading: Math.atan2(dz, dx) };
};

/** Where across an opening the way meets it, and the way it runs there heading out. */
const crossingAt = (context: ChunkContext, side: Side, span: Vec2): { along: number; heading: number } => {
    const edge = context.info.edges[side];
    if (edge.shape.kind !== 'open') return { along: (span[0] + span[1]) / 2, heading: outwardOf(side) };
    if (isSkyway(edge.neighbor.zone)) return swingAt(context, side);
    return { along: crossingOf(context, side), heading: outwardOf(side) };
};

/** The openings at the floor, not above it or sunk below it, each with the way's half width as far as the opening allows. */
const mouthsOf = (context: ChunkContext): Mouth[] =>
    sides.flatMap((side) => {
        const edge = context.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (!span || Math.abs(edge.level) > 0.05) return [];
        const half = edge.shape.kind === 'open' ? wayHalf : Math.min(wayHalf, (span[1] - span[0]) / 2 - 0.05);
        return [{ side, half, ...crossingAt(context, side, span) }];
    });

/** How far either side of a mouth's crossing its way covers the border, slanting across it. */
const mouthSpread = ({ side, half, heading }: Mouth): number =>
    half / Math.max(0.5, Math.abs(Math.cos(heading - outwardOf(side)))) + 0.05;

/** The strip from the border at `side`, `half` either side of `along`, in to `depth`. */
const stripRect = (context: ChunkContext, side: Side, along: number, half: number, depth: number): Rect => {
    const { size } = context;
    const [a0, a1] = [along - half, along + half];
    switch (side) {
        case 'n':
            return { x0: a0, x1: a1, z0: 0, z1: depth };
        case 's':
            return { x0: a0, x1: a1, z0: size - depth, z1: size };
        case 'w':
            return { x0: 0, x1: depth, z0: a0, z1: a1 };
        default:
            return { x0: size - depth, x1: size, z0: a0, z1: a1 };
    }
};

const toward = (from: Vec2, to: Vec2): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

/** Where the way from `mouth` crosses the border, heading out. */
const mouthEnd = (context: ChunkContext, { side, along, half, heading }: Mouth): WayEnd => {
    const { size } = context;
    const point: Vec2 = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] }[side] as Vec2;
    return { point, heading, half, stops: false };
};

/** Guards along the straight line `from`–`to` at the floor, but over `gaps`: ranges of the coordinate it runs along. */
const guardLine = (
    context: ChunkContext,
    [from, to]: [Vec2, Vec2],
    gaps: readonly Vec2[],
    guard: GuardOptions,
): void => {
    const axis = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) ? 0 : 1;
    const sign = Math.sign(to[axis] - from[axis]);
    const distances = gaps.map(([a, b]): Vec2 => {
        const [p, q] = [(a - from[axis]) * sign, (b - from[axis]) * sign];
        return [Math.min(p, q), Math.max(p, q)];
    });
    addPathGuard(context, [from, to], 0, { ...guard, gaps: distances });
};

/**
 * Two lanes side by side down from a landing at `level`, `along` metres from their middle line: a straight
 * stair `length` long and, on the `hand` side of it, a straight slide. Seen from the stair's foot: their
 * outer edges either side, and where the slide's middle runs.
 */
const lanesOf = (along: number, hand: number) => {
    const slideAlong = along + hand * (stairWidth / 2 + slide.gap + slide.width / 2 + slide.wall);
    const [stairSide, slideSide] = [
        along - (hand * stairWidth) / 2,
        slideAlong + hand * (slide.width / 2 + slide.wall),
    ];
    return { slideAlong, span: [Math.min(stairSide, slideSide), Math.max(stairSide, slideSide)] as Vec2 };
};

/** A landing slab of the ways at `level` over `outline`, railed but along its `openEdges`. */
const addLanding = (
    context: ChunkContext,
    look: StairLook,
    outline: Vec2[],
    level: number,
    openEdges: number[],
): void =>
    addSlab(context, outline, level, {
        thickness: 0.3,
        material: 'skyPaving',
        sideMaterial: 'heavenWhite',
        guard: look.guard,
        openEdges,
    });

/** A floating straight stair in the room's look, and a straight slide of white beside it down to the floor. */
const addStairAndSlide = (
    context: ChunkContext,
    look: StairLook,
    stair: Pick<FlightOptions, 'start' | 'heading' | 'from' | 'to' | 'tread'>,
    chute: Pick<SlideOptions, 'top' | 'heading' | 'length' | 'from'>,
): void => {
    addFlight(context, {
        ...stair,
        width: stairWidth,
        material: look.material,
        sideMaterial: look.sideMaterial,
        support: { kind: 'floating' },
        left: look.guard,
        right: look.guard,
        finish: look.finish,
    });
    addSlide(context, { ...chute, to: 0.02, width: slide.width, material: 'heavenWhite' });
};

/** How far up from its foot a straight stair `length` long rising `rise` is too low to walk under. */
const lowLengthOf = (length: number, rise: number): number => Math.min(length, (length * (headroom + 0.4)) / rise);

/** The tilts a straight stair may take from square to its wall, squarest first, so a long one fits across the room. */
const tilts = [0, 0.4, -0.4, 0.7, -0.7] as const;

/** How far a slanting stair's foot room keeps from every border, so a way can swing round into it. */
const slantedFootClear = 2.5;

/**
 * A straight stair up to `opening` from the room, a straight slide beside it coming back down, and a landing
 * across both from the opening: square to the wall, or slanting across the room where a long climb needs the
 * room to fit, with floor left beyond its foot for a way to come round to it. Nothing where none fits.
 */
const flightTo = (context: ChunkContext, opening: RaisedOpening, look: StairLook): Flight | undefined => {
    const { size } = context;
    const frame = wallFrame(opening.side);
    const { along } = crossingAt(context, opening.side, opening.span);
    const preferred = along < size / 2 ? 1 : -1;
    const top = frame.point(along, landingDepth);
    for (const tilt of tilts)
        for (const tread of treads)
            for (const hand of [preferred, -preferred]) {
                const down = frame.heading + tilt;
                const length = flightLength(opening.level, tread);
                const at = (across: number, on: number): Vec2 =>
                    polar(polar(top, frame.alongAngle + tilt, across), down, on);
                const { slideAlong, span } = lanesOf(0, hand);
                const corners = [at(span[0], 0), at(span[1], 0), at(span[0], length), at(span[1], length)];
                const middle = (span[0] + span[1]) / 2;
                if (
                    !insideChunk(context, corners, 0.3) ||
                    !insideChunk(context, [at(middle, length + footRoom)], tilt === 0 ? 0.4 : slantedFootClear)
                )
                    continue;
                // The landing reaches back to the border at least as wide as the way that meets it there.
                const border = (across: number): Vec2 => frame.point(across, -worldConfig.wallHalfThickness);
                const reach = [
                    Math.min(along + span[0] * Math.cos(tilt), along - wayHalf),
                    Math.max(along + span[1] * Math.cos(tilt), along + wayHalf),
                ];
                const landing = [border(reach[0]), border(reach[1]), corners[1], corners[0]];
                return {
                    kind: 'flight',
                    end: {
                        point: at(middle, length),
                        heading: down + Math.PI,
                        half: (span[1] - span[0]) / 2 + 0.1,
                        stops: true,
                    },
                    // Only the stair's foot is too low to walk under; higher, a way may pass beneath it.
                    ground: boundsOf(
                        [span[0], span[1]].flatMap((across) => [
                            at(across, length),
                            at(across, Math.max(0, length - lowLengthOf(length, opening.level))),
                        ]),
                    ),
                    build: () => {
                        addLanding(context, look, landing, opening.level, [0, 2]);
                        addStairAndSlide(
                            context,
                            look,
                            { start: top, heading: down, from: opening.level, to: 0, tread },
                            { top: at(slideAlong, 0), heading: down, length, from: opening.level },
                        );
                    },
                };
            }
    return undefined;
};

/**
 * Winds up to the point `top` at `level`, round `center`, arriving heading `heading`, and from the ground
 * at the same point heading the same way: as many whole turns as keep a head clear under each.
 */
const windUp = (context: ChunkContext, look: StairLook, center: Vec2, top: Vec2, level: number, heading: number) => {
    const angle = Math.atan2(top[1] - center[1], top[0] - center[0]);
    // Climbing turns the way that walks the steps at `top` towards `heading`.
    const turning = Math.cos(angle + Math.PI / 2 - heading) > 0 ? 1 : -1;
    const sweep = turning * Math.PI * 2 * Math.max(1, Math.floor(level / risePerTurn));
    addSpiralStair(context, {
        center,
        inner: pole,
        outer: spiralReach,
        startAngle: angle - sweep,
        sweep,
        from: 0,
        to: level,
        material: look.material,
        finish: look.finish,
        guard: look.guard,
        post: 'spireGold',
    });
};

/** The floor a spiral's terrace takes, whole within the chunk. */
const padFits = (context: ChunkContext, [x, z]: Vec2): boolean => {
    const reach = spiralReach + padRing + 0.3;
    return Math.min(x, z) > reach && Math.max(x, z) < context.size - reach;
};

/**
 * Every place a spiral could stand to wind up to `opening`, too high for a straight stair, its bridge running
 * straight from its head to the opening: the farthest out into the room first, the nearest its wall last.
 */
const spiralsTo = (context: ChunkContext, opening: RaisedOpening, look: StairLook): Spiral[] => {
    const { size } = context;
    const frame = wallFrame(opening.side);
    const { along } = crossingAt(context, opening.side, opening.span);
    const half = stairWidth / 2;
    const inward = along < size / 2 ? 1 : -1;
    return [size / 2 - 0.5, 6.5, 5.5, 4.5, 3.6].flatMap((depth) =>
        [inward, -inward].flatMap((hand): Spiral[] => {
            const center = frame.point(along + hand * walkingLine, depth);
            if (!padFits(context, center)) return [];
            return [
                {
                    kind: 'spiral',
                    center,
                    aloft: frame.rect([along - half, along + half], [0, depth]),
                    build: () => {
                        windUp(
                            context,
                            look,
                            center,
                            frame.point(along, depth),
                            opening.level,
                            frame.heading + Math.PI,
                        );
                        addLanding(
                            context,
                            look,
                            frame.outline([along - half, along + half], [-worldConfig.wallHalfThickness, depth]),
                            opening.level,
                            [0, 2],
                        );
                    },
                },
            ];
        }),
    );
};

/** Whether every corner of `outline` lies `margin` inside the chunk. */
const insideChunk = (context: ChunkContext, outline: readonly Vec2[], margin: number): boolean =>
    outline.every(([x, z]) => Math.min(x, z) > margin && Math.max(x, z) < context.size - margin);

/** How far a stairway along `heading` through the middle of the room reaches: back to its terrace, on to its landing's end. */
const stairwayReach = (context: ChunkContext, at: (along: number, across?: number) => Vec2, span: Vec2) => {
    let back = 0;
    while (insideChunk(context, [at(-back - 0.1)], hubRadius + 0.5)) back += 0.1;
    let on = 0;
    while (insideChunk(context, [at(on + 0.1, span[0]), at(on + 0.1, span[1])], 0.4)) on += 0.1;
    return { back, on };
};

/** The stairway to heaven climbing along `heading`, its slide on the `hand` side of it. */
const stairwayAlong = (context: ChunkContext, look: StairLook, heading: number, hand: number) => {
    const middle: Vec2 = [context.size / 2, context.size / 2];
    const { slideAlong, span } = lanesOf(0, hand);
    /** A point `along` the stairway's line from the middle of the room and `across` it. */
    const at = (along: number, across = 0): Vec2 => polar(polar(middle, heading, along), heading + Math.PI / 2, across);
    const { back, on } = stairwayReach(context, at, span);
    const foot = -back + hubRadius + 0.2;
    const rise = Math.min(stairway.highest, Math.floor((on - stairway.landing - foot) / treads[0]) * 0.18);
    const length = flightLength(rise);
    const head = foot + length;
    const lowLength = lowLengthOf(length, rise);
    const climb: Flight = {
        kind: 'flight',
        end: { point: at(foot, (span[0] + span[1]) / 2), heading, half: (span[1] - span[0]) / 2 + 0.1, stops: true },
        ground: boundsOf([span[0], span[1]].flatMap((across) => [at(foot, across), at(foot + lowLength, across)])),
        build: () => {
            addStairAndSlide(
                context,
                look,
                { start: at(foot), heading, from: 0, to: rise },
                { top: at(head, slideAlong), heading: heading + Math.PI, length, from: rise },
            );
            addLanding(
                context,
                look,
                [at(head, span[1]), at(head, span[0]), at(on, span[0]), at(on, span[1])],
                rise,
                [0],
            );
            addGateOfLight(
                context,
                {
                    position: at(head + stairway.landing * 0.6),
                    turns: 0,
                    elevation: rise,
                    pose: { yaw: Math.atan2(Math.cos(heading), Math.sin(heading)) },
                },
                glowOf(context),
            );
        },
    };
    return { hub: { center: at(-back), radius: hubRadius }, climb, rise };
};

/**
 * A stairway to heaven: a long straight stair climbing from a round terrace across the room into the sky, a
 * straight slide beside it, and at its head a landing with a gate of light. Every way it could climb, the
 * highest first; the stair passes high over the ways beyond its foot.
 */
const stairwaysToHeaven = (context: ChunkContext, look: StairLook): { hub: Disc; climb: Flight; rise: number }[] => {
    const hand = context.random.chance(0.5) ? 1 : -1;
    return Array.from({ length: 8 }, (_, index) => stairwayAlong(context, look, (index * Math.PI) / 4, hand))
        .filter((plan) => plan.rise >= 4.5)
        .sort((a, b) => b.rise - a.rise);
};

/** A stretch of a way within any of `rects`, unless the way stops at a stair whose foot the rect is. */
const blockedBy = (point: Vec2, climb: Climb, cuts: Ribbon['cuts']): boolean =>
    climb.kind === 'spiral'
        ? distanceBetween(point, climb.center) <= spiralReach + 0.3
        : !cuts.some((cut) => cut.point === climb.end.point) && rectContains(expandRect(climb.ground, 0.5), point);

/** Points along the cubic from `p0` to `p3` that leaves towards `p1` and arrives from `p2`. */
const bezier = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, segments = 20): Vec2[] =>
    Array.from({ length: segments + 1 }, (_, index) => {
        const t = index / segments;
        const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
        return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
    });

/** The way from `end` back into the room, and on past it where it crosses the border. */
const endOf = (end: WayEnd, bend: number) => ({
    inside: polar(end.point, end.heading + Math.PI, bend),
    beyond: end.stops ? [] : [polar(end.point, end.heading, runOn)],
    cuts: end.stops ? [{ point: end.point, heading: end.heading }] : [],
});

/** A way from `start`, on a terrace, sweeping out to `end`. */
const wayOut = (start: Vec2, end: WayEnd): Ribbon => {
    const bend = distanceBetween(start, end.point) * 0.45;
    const { inside, beyond, cuts } = endOf(end, bend);
    const leaving = polar(start, toward(start, inside), bend * 0.5);
    return { path: [...bezier(start, leaving, inside, end.point), ...beyond], halves: [end.half, end.half], cuts };
};

/** One way from `a` to `b`: straight where they face each other, else a long sweeping curve. */
const wayAcross = (a: WayEnd, b: WayEnd): Ribbon => {
    const bend = distanceBetween(a.point, b.point) * 0.4;
    const [from, to] = [endOf(a, bend), endOf(b, bend)];
    return {
        path: [...from.beyond, ...bezier(a.point, from.inside, to.inside, b.point), ...to.beyond],
        halves: [a.half, b.half],
        cuts: [...from.cuts, ...to.cuts],
    };
};

/** The point on the ring round the spiral at `center` facing `target`, where a way meets it. */
const ringPoint = (center: Vec2, target: Vec2): Vec2 =>
    polar(center, toward(center, target), spiralReach + padRing / 2);

/**
 * The ways joining every end and every spiral: to the round terrace or the spiral at `main`, or with
 * neither, from one end straight or sweeping to the other.
 */
const connect = (ends: readonly WayEnd[], spirals: readonly Spiral[], main: Disc | Spiral | undefined): Ribbon[] => {
    if (!main) return ends.length === 2 ? [wayAcross(ends[0], ends[1])] : [];
    const from = (target: Vec2) => ('kind' in main ? ringPoint(main.center, target) : main.center);
    return [
        ...ends.map((end) => wayOut(from(end.point), end)),
        ...spirals
            .filter((spiral) => spiral !== main)
            .map(
                (spiral): Ribbon => ({
                    path: [from(spiral.center), ringPoint(spiral.center, main.center)],
                    halves: [wayHalf, wayHalf],
                    cuts: [],
                }),
            ),
    ];
};

/**
 * Whether the middle of every way keeps off every spiral's steps and every stair it does not end at, and
 * inside the chunk but where it crosses the border at a mouth.
 */
const waysFit = (context: ChunkContext, ribbons: readonly Ribbon[], climbs: readonly Climb[]): boolean => {
    const { size } = context;
    const margin = wayHalf + 0.3;
    return ribbons.every(({ path, cuts }) => {
        const mouths = [path[0], path[path.length - 1]].filter(
            (point) => Math.min(point[0], point[1]) < 0 || Math.max(point[0], point[1]) > size,
        );
        return path.every((point) => {
            const inside = Math.min(point[0], point[1]) > margin && Math.max(point[0], point[1]) < size - margin;
            if (!inside && !mouths.some((mouth) => distanceBetween(point, mouth) < runOn + 2)) return false;
            return climbs.every((climb) => !blockedBy(point, climb, cuts));
        });
    });
};

/** Whether `spiral` stands clear of the climbs already placed and of the first few metres of every mouth's way. */
const spiralFits = (context: ChunkContext, spiral: Spiral, placed: readonly Climb[], mouths: readonly Mouth[]) => {
    const steps = rectAround(spiral.center, spiralReach + 0.3);
    if (mouths.some((mouth) => rectsOverlap(steps, stripRect(context, mouth.side, mouth.along, mouthSpread(mouth), 3))))
        return false;
    return placed.every((other) =>
        other.kind === 'flight'
            ? !rectsOverlap(steps, expandRect(other.ground, 0.6))
            : distanceBetween(spiral.center, other.center) > 2 * spiralReach + 1.2 &&
              !rectsOverlap(spiral.aloft, rectAround(other.center, spiralReach + 0.2)) &&
              !rectsOverlap(other.aloft, rectAround(spiral.center, spiralReach + 0.2)),
    );
};

/**
 * The climbs to every raised opening, a straight stair where one fits clear of those already placed, the
 * highest first; and the openings left over, which a spiral must climb to.
 */
const straightClimbs = (context: ChunkContext, look: StairLook) =>
    raisedOpenings(context).reduce<{ flights: Flight[]; left: RaisedOpening[] }>(
        ({ flights, left }, opening) => {
            const flight = flightTo(context, opening, look);
            const clear =
                flight && flights.every((other) => !rectsOverlap(expandRect(flight.ground, 0.6), other.ground));
            return clear ? { flights: [...flights, flight], left } : { flights, left: [...left, opening] };
        },
        { flights: [], left: [] },
    );

/**
 * The spirals to try for the openings no straight stair reaches, best first: each place the spiral to the
 * highest can stand, the others where they first fit beside it.
 */
const spiralPlans = (
    context: ChunkContext,
    look: StairLook,
    mouths: readonly Mouth[],
    flights: readonly Climb[],
    left: readonly RaisedOpening[],
): Spiral[][] => {
    const [first, ...rest] = left.map((opening) => spiralsTo(context, opening, look));
    if (!first) return [[]];
    const plans = first
        .filter((spiral) => spiralFits(context, spiral, flights, mouths))
        .map((spiral) =>
            rest.reduce<Spiral[]>(
                (placed, choices) => {
                    const fits = choices.find((choice) => spiralFits(context, choice, [...flights, ...placed], mouths));
                    return fits ? [...placed, fits] : placed;
                },
                [spiral],
            ),
        );
    return plans.length ? plans : [[]];
};

/** One way of laying a room's ways: where they meet, if anywhere, the ways, and the climbs they reach. */
type Layout = { hub?: Disc; ribbons: Ribbon[]; climbs: Climb[] };

/** Ways from every mouth to a stairway to heaven's terrace, for each way the stairway could climb. */
const heavenwardLayouts = (context: ChunkContext, look: StairLook, mouths: readonly Mouth[]): Layout[] =>
    stairwaysToHeaven(context, look).map(({ hub, climb }) => ({
        hub,
        ribbons: connect([...mouths.map((mouth) => mouthEnd(context, mouth)), climb.end], [], hub),
        climbs: [climb],
    }));

/** Lays out a room's ways and climbs: the first plan whose ways fit, or the first of all where none does. */
const planWays = (context: ChunkContext, look: StairLook, options: WayOptions): Ways => {
    const { size } = context;
    const mouths = mouthsOf(context);
    const finish = (layout: Layout): Ways => ({ ...layout, look, spots: [] });
    if (options.heavenward) {
        const layouts = heavenwardLayouts(context, look, mouths);
        const chosen = layouts.find((each) => waysFit(context, each.ribbons, each.climbs)) ?? layouts[0];
        if (chosen) return finish(chosen);
    }
    const { flights, left } = straightClimbs(context, look);
    const ends = [...mouths.map((mouth) => mouthEnd(context, mouth)), ...flights.map((flight) => flight.end)];
    const middle = size / 2;
    const hubs = [
        [0, 0],
        [1.5, 0],
        [-1.5, 0],
        [0, 1.5],
        [0, -1.5],
    ].map(([dx, dz]): Disc => ({ center: [middle + dx, middle + dz], radius: options.hub ?? hubRadius }));
    const tries = spiralPlans(context, look, mouths, flights, left).flatMap((spirals): Layout[] => {
        const climbs = [...flights, ...spirals];
        if (spirals.length && options.hub === undefined)
            return [{ ribbons: connect(ends, spirals, spirals[0]), climbs }];
        if (ends.length === 2 && !spirals.length && options.hub === undefined)
            return [{ ribbons: connect(ends, spirals, undefined), climbs }];
        return hubs.map((hub) => ({ hub, ribbons: connect(ends, spirals, hub), climbs }));
    });
    return finish(tries.find((each) => waysFit(context, each.ribbons, each.climbs)) ?? tries[0]);
};

/** The signed distance from the side of `ribbon`, negative on it. */
const ribbonField =
    ({ path, halves, cuts }: Ribbon): WayField =>
    (point) => {
        let nearest = Number.POSITIVE_INFINITY;
        for (let i = 0; i < path.length - 1; i++) {
            const closest = closestOnSegment(point, path[i], path[i + 1]);
            const along = distanceBetween(path[i], closest) / (distanceBetween(path[i], path[i + 1]) || 1);
            const t = (i + along) / (path.length - 1);
            nearest = Math.min(nearest, distanceBetween(point, closest) - (halves[0] + (halves[1] - halves[0]) * t));
        }
        for (const { point: at, heading } of cuts)
            nearest = Math.max(
                nearest,
                (point[0] - at[0]) * Math.cos(heading) + (point[1] - at[1]) * Math.sin(heading),
            );
        return nearest;
    };

/** Where on the chunk's border a point lies, as the distance round it from the north-west corner, clockwise. */
const roundBorder = (size: number, [x, z]: Vec2): number => {
    if (z < 1e-3) return x;
    if (x > size - 1e-3) return size + z;
    if (z > size - 1e-3) return 3 * size - x;
    return 4 * size - z;
};

/** The point `distance` round the border from the north-west corner, clockwise. */
const onBorder = (size: number, distance: number): Vec2 => {
    const d = ((distance % (4 * size)) + 4 * size) % (4 * size);
    if (d < size) return [d, 0];
    if (d < 2 * size) return [size, d - size];
    if (d < 3 * size) return [3 * size - d, size];
    return [0, 4 * size - d];
};

/**
 * The outlines of the floor `field` leaves open: each loop round open floor, and the chains that meet the
 * border joined along it through the mouths between them.
 */
const outlinesOf = (context: ChunkContext, chains: readonly Vec2[][], field: WayField): Vec2[][] => {
    const { size } = context;
    const closed = (chain: readonly Vec2[]) =>
        chain.length > 3 && distanceBetween(chain[0], chain[chain.length - 1]) < 1e-6;
    const loops = chains.filter(closed).filter((loop) => {
        const normal = wallNormal(loop[0], loop[1]);
        const middle: Vec2 = [(loop[0][0] + loop[1][0]) / 2, (loop[0][1] + loop[1][1]) / 2];
        return pointInPolygon([middle[0] + normal[0] * 0.05, middle[1] + normal[1] * 0.05], loop);
    });
    const open = chains.filter((chain) => !closed(chain));
    const left = new Set(open);
    const outlines: Vec2[][] = loops.map((loop) => loop.slice(0, -1));
    for (const startChain of open) {
        if (!left.has(startChain)) continue;

        const outline: Vec2[] = [];
        let chain: Vec2[] | undefined = startChain;
        while (chain && left.has(chain)) {
            left.delete(chain);
            outline.push(...chain);
            const from = roundBorder(size, chain[chain.length - 1]);
            const way = field(onBorder(size, from + 0.05)) < 0 ? 1 : -1;
            const gapTo = (other: Vec2[]) =>
                ((((roundBorder(size, other[0]) - from) * way) % (4 * size)) + 4 * size) % (4 * size);
            const next: Vec2[] | undefined = open.reduce<Vec2[] | undefined>(
                (best, other) => (best === undefined || gapTo(other) < gapTo(best) ? other : best),
                undefined,
            );
            if (!next) break;
            const gap = gapTo(next);
            for (let corner = 0; corner < 4 * size; corner += size) {
                const passed = ((((corner - from) * way) % (4 * size)) + 4 * size) % (4 * size);
                if (passed > 0 && passed < gap) outline.push(onBorder(size, corner));
            }
            chain = next;
        }
        outlines.push(outline);
    }
    return outlines;
};

/** The stretches of `path` within any of `rects`, as distances along it. */
const stretchesWithin = (path: readonly Vec2[], rects: readonly Rect[]): Vec2[] => {
    const stretches: Vec2[] = [];
    let distance = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const [a, b] = [path[i], path[i + 1]];
        const length = distanceBetween(a, b);
        for (const rect of rects) {
            // Clipped to the rect along both axes, as fractions of the segment.
            let [enter, leave] = [0, 1];
            for (const [axis, low, high] of [
                [0, rect.x0, rect.x1],
                [1, rect.z0, rect.z1],
            ] as const) {
                const delta = b[axis] - a[axis];
                if (Math.abs(delta) < 1e-9) {
                    if (a[axis] < low || a[axis] > high) leave = -1;
                    continue;
                }
                const [t0, t1] = [(low - a[axis]) / delta, (high - a[axis]) / delta];
                enter = Math.max(enter, Math.min(t0, t1));
                leave = Math.min(leave, Math.max(t0, t1));
            }
            if (leave > enter) stretches.push([distance + enter * length, distance + leave * length]);
        }
        distance += length;
    }
    return stretches;
};

/**
 * Guards along each side open at the floor but over the way's mouth, so nobody steps off the next place's
 * edge into the air. Two ways over the clouds side by side at one height need none: each guards its own.
 */
const borderGuards = (context: ChunkContext, mouths: readonly Mouth[], guard: GuardOptions): void => {
    const { size } = context;
    const inset = 0.15;
    for (const side of sides) {
        const edge = context.info.edges[side];
        if (edge.shape.kind === 'wall' || edge.level > 0.05) continue;
        if (isSkyway(edge.neighbor.zone) && Math.abs(edge.rise) < 0.05) continue;
        const line: [Vec2, Vec2] = {
            n: [
                [inset, inset],
                [size - inset, inset],
            ],
            s: [
                [inset, size - inset],
                [size - inset, size - inset],
            ],
            w: [
                [inset, inset],
                [inset, size - inset],
            ],
            e: [
                [size - inset, inset],
                [size - inset, size - inset],
            ],
        }[side] as [Vec2, Vec2];
        const gaps = mouths
            .filter((mouth) => mouth.side === side)
            .map((mouth): Vec2 => [mouth.along - mouthSpread(mouth), mouth.along + mouthSpread(mouth)]);
        guardLine(context, line, gaps, guard);
    }
};

/** The floor `field` leaves open, traced, laid as a slab of `material` at `level`, and its traced sides. */
const paveField = (
    context: ChunkContext,
    field: WayField,
    { material, thickness, level }: { material: MaterialKey; thickness: number; level: number },
    hole?: readonly Vec2[],
): Vec2[][] => {
    const chains = traceField(field).filter((chain) => chain.length > 1);
    for (const outline of outlinesOf(context, chains, field))
        addSlab(context, hole ? pierced(outline, hole) : outline, level, {
            thickness,
            material,
            sideMaterial: 'heavenWhite',
            guard: false,
        });
    return chains;
};

/**
 * `outline` with `hole` cut out of it, where it lies inside: the hole joined to the outline's nearest corner
 * by a seam of no width, so the slab is still one outline.
 */
const pierced = (outline: readonly Vec2[], hole: readonly Vec2[]): Vec2[] => {
    if (!hole.every((point) => pointInPolygon(point, outline))) return [...outline];

    const distanceTo = (point: Vec2) => Math.min(...hole.map((corner) => distanceBetween(point, corner)));
    const nearest = outline.reduce(
        (best, point, index) => (distanceTo(point) < distanceTo(outline[best]) ? index : best),
        0,
    );
    const entry = hole.reduce(
        (best, corner, index) =>
            distanceBetween(corner, outline[nearest]) < distanceBetween(hole[best], outline[nearest]) ? index : best,
        0,
    );
    // Round the hole the other way from the outline, so the cut is a hole and not more slab.
    const round = [...hole.slice(entry), ...hole.slice(0, entry + 1)];
    const turned = Math.sign(signedArea(outline)) === Math.sign(signedArea(hole)) ? round.reverse() : round;
    return [...outline.slice(0, nearest + 1), ...turned, ...outline.slice(nearest)];
};

/** The signed distance from the edge of the polygon `outline`, negative inside it. */
const polygonField =
    (outline: readonly Vec2[]): WayField =>
    (point) => {
        let nearest = Number.POSITIVE_INFINITY;
        for (let i = 0; i < outline.length; i++) {
            const closest = closestOnSegment(point, outline[i], outline[(i + 1) % outline.length]);
            nearest = Math.min(nearest, distanceBetween(point, closest));
        }
        return pointInPolygon(point, outline) ? -nearest : nearest;
    };

/**
 * The white joints across a way of glass between one pane and the next, every `glass.paneMeters` along it,
 * each flush with the glass and as deep as it. None lies on the stone of `terraces`.
 */
const addPaneJoints = (context: ChunkContext, ribbon: Ribbon, terraces: WayField): void => {
    const { path, halves } = ribbon;
    const onWay = ribbonField(ribbon);
    let walked = 0;
    let next = glass.paneMeters;
    for (let i = 0; i < path.length - 1; i++) {
        const [from, to] = [path[i], path[i + 1]];
        const length = distanceBetween(from, to);
        const heading = Math.atan2(to[1] - from[1], to[0] - from[0]);
        for (; next <= walked + length; next += glass.paneMeters) {
            const along = (next - walked) / length;
            const at: Vec2 = [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
            const inside = at.every((value) => value > 0.1 && value < context.size - 0.1);
            if (!inside || onWay(at) > -0.2 || terraces(at) < 0.3) continue;

            const half = halves[0] + ((halves[1] - halves[0]) * (i + along)) / (path.length - 1);
            context.mesh.orientedBox(
                'heavenWhite',
                [at[0], 0.004 - glass.thickness / 2, at[1]],
                [glass.jointWidth, glass.thickness + 0.008, 2 * half],
                [0, -heading, 0],
            );
        }
        walked += length;
    }
};

/** The nearest of `fields` at each point: the floor any of them leaves open. */
const unionOf =
    (fields: readonly WayField[]): WayField =>
    (point) =>
        fields.reduce((nearest, each) => Math.min(nearest, each(point)), Number.POSITIVE_INFINITY);

/**
 * The slide into hell and the column it winds round, in metres. The round terrace (`hub`) rings a stairwell
 * down the hollow column (`well` inside, `column` outside), a spiral stair in it falling `stairPerTurn` a
 * turn from a landing `landingSweep` radians round. The slide runs `radius` out, first diving `dive` in the first `diveSweep` radians round, then falling
 * about `perTurn` a turn. At the foot a landing rings the column, `landing` out.
 */
const chuteLook = {
    hub: 4.2,
    well: 2.95,
    landingSweep: 0.8,
    column: 3.2,
    stairPerTurn: 3.6,
    radius: 5,
    width: 1,
    dive: 3.5,
    diveSweep: Math.PI / 3,
    perTurn: 12,
    landing: 5.9,
} as const;

/**
 * A slide into hell from the round terrace: the pad it is stepped onto from, the outline of the stairwell
 * cut out of the terrace, the gaps in the rail where the slide and the stair begin, and how to build it.
 */
type Chute = { pad: Disc; well: Vec2[]; gaps: Rect[]; build: () => void };

/** Where a way first crosses the circle `radius` round `center`, as an angle round it, if it does. */
const crossingRound = (path: readonly Vec2[], center: Vec2, radius: number): number | undefined => {
    for (let i = 0; i < path.length - 1; i++) {
        const [a, b] = [distanceBetween(path[i], center), distanceBetween(path[i + 1], center)];
        if ((a - radius) * (b - radius) > 0) continue;

        const t = (radius - a) / (b - a || 1);
        const [x, z] = [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t];
        return Math.atan2(z - center[1], x - center[0]);
    }
    return undefined;
};

/** `angle` brought within half a turn either side of nothing. */
const wrapped = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * The sweep that winds from `start` about `nominal` round and on to face `toward`, never less than `least`.
 */
const sweepToward = (start: number, nominal: number, toward: number, least: number): number => {
    let sweep = nominal + wrapped(toward - (start + nominal));
    while (sweep < least) sweep += Math.PI * 2;
    return sweep;
};

/**
 * Where the slide into hell starts round the column: just past a way crossing over it, where the widest
 * stretch follows before the next, so its first plunge runs under no way.
 */
const chuteStart = (ribbons: readonly Ribbon[], center: Vec2): number => {
    const { radius } = chuteLook;
    const crossings = ribbons
        .flatMap(({ path, halves }) => {
            const angle = crossingRound(path, center, radius);
            const reach = Math.asin(Math.min(1, (Math.max(...halves) + 0.35) / radius));
            return angle === undefined ? [] : [{ angle, reach }];
        })
        .sort((a, b) => a.angle - b.angle);
    if (!crossings.length) return 0;

    const gaps = crossings.map((crossing, index) => {
        const next = crossings[(index + 1) % crossings.length];
        const span = wrapped(next.angle - crossing.angle - 1e-6) + Math.PI;
        return { from: crossing.angle + crossing.reach, open: span - crossing.reach - next.reach };
    });
    return gaps.reduce((best, gap) => (gap.open > best.open ? gap : best)).from + 0.1;
};

/** The way out of the room at `side`, as an angle on the floor plane round the middle of the room. */
const sideAngle: Record<Side, number> = { n: -Math.PI / 2, e: 0, s: Math.PI / 2, w: Math.PI };

/**
 * The hollow column of black rock the slide into hell winds round, `depth` down from under the terrace,
 * ringed outside with seams of red light, a doorway at its foot facing `side`, a spiral stair winding down
 * inside it from `top` round to the doorway.
 */
const addChuteColumn = (context: ChunkContext, center: Vec2, depth: number, side: Side, top: number): void => {
    const { well, column, stairPerTurn } = chuteLook;
    const facing = sideAngle[side];
    const doorHeight = 2.4;
    // The column's walls, inside and out, open at the doorway and over it from the doorway's head up.
    for (const [radius, inward] of [
        [column, -1],
        [well, 1],
    ] as const) {
        const gap = Math.asin(0.7 / radius);
        const round = arcPath(center, radius, facing + gap, facing + Math.PI * 2 - gap, 30);
        const over = arcPath(center, radius, facing - gap, facing + gap, 3);
        context.mesh.wall('hellBasalt', round, [-depth, -slabThickness], inward, { smooth: true });
        context.mesh.wall('hellBasalt', over, [-depth + doorHeight, -slabThickness], inward, { smooth: true });
        const span = { bottom: -depth - 1, top: -slabThickness };
        for (let i = 0; i < round.length - 1; i++) context.addSegmentCollider(round[i], round[i + 1], 0.06, span);
        context.addSegmentCollider(over[0], over[over.length - 1], 0.06, { ...span, bottom: -depth + doorHeight });
    }
    const floor = arcPath(center, well, 0, Math.PI * 2, 32).slice(0, -1);
    context.mesh.polygon('hellFloor', floor, -depth);
    context.addFloorPolygon(floor.map(([x, z]): Vec3 => [x, -depth, z]));
    for (let y = -slabThickness - 6; y > -depth + 3; y -= 9)
        context.mesh.cylinder('bloodGlow', center, column + 0.02, [y, y + 0.1], { segments: 28, capped: false });
    const turns = depth / stairPerTurn;
    addSpiralStair(context, {
        center,
        inner: 0.3,
        outer: well - 0.1,
        startAngle: top,
        sweep: sweepToward(top, turns * Math.PI * 2, facing - 0.6, Math.PI),
        from: 0,
        to: -depth,
        material: 'hellBasalt',
        guard: { style: 'none' },
        post: 'hellBasalt',
    });
    for (let y = -6; y > -depth; y -= 18)
        context.addLight([center[0], y, center[1]], {
            color: skyGlows.fallen.color,
            candela: 4,
            behavior: steadyLight,
        });
};

/**
 * The landing ringing the foot of the column, `depth` down, where the slide runs off at `foot`: railed, a
 * way from it to the doorway of `descent`, a red lamp beside it, its rail open at the column's doorway.
 */
const addChuteLanding = (context: ChunkContext, center: Vec2, descent: Descent, guard: GuardOptions): void => {
    const { landing, column, radius } = chuteLook;
    const depth = descent.depth;
    const door = borderPoint(context.size, descent.side, (descent.span[0] + descent.span[1]) / 2);
    const toward = Math.atan2(door[1] - center[1], door[0] - center[0]);
    const half = Math.min(wayHalf, (descent.span[1] - descent.span[0]) / 2 - 0.05);
    const field = unionOf([
        (point: Vec2) =>
            Math.max(distanceBetween(point, center) - landing, column - 0.1 - distanceBetween(point, center)),
        ribbonField({ path: [polar(center, toward, radius), door], halves: [wayHalf, half], cuts: [] }),
    ]);
    const chains = paveField(context, field, { material: 'skyPaving', thickness: slabThickness, level: -depth });
    const gaps = [rectAround(door, half + 0.3), rectAround(polar(center, sideAngle[descent.side], column), 0.9)];
    for (const chain of chains) addPathGuard(context, chain, -depth, { ...guard, gaps: stretchesWithin(chain, gaps) });
    const lamp = polar(center, toward + 0.9, landing - 0.4);
    addOrbLamp(context, { position: lamp, turns: 0, elevation: -depth }, 2.6, skyGlows.fallen);
};

/**
 * The slide into hell, where the room descends to a neighbour far below (`shaftDescent`): from a pad beside
 * the round terrace it winds down round a hollow column of black rock under it, unbroken, and runs off onto
 * a landing by the doorway at the neighbour's floor; a stair winds back up inside the column. With no
 * neighbour below, there is only the terrace.
 */
const planChute = (context: ChunkContext, ways: Ways, { center }: Disc): Chute | undefined => {
    const descent = shaftDescent(context);
    if (!descent) return undefined;

    const { radius, width, dive, diveSweep, perTurn, well, landingSweep } = chuteLook;
    const depth = descent.depth;
    const start = chuteStart(ways.ribbons, center);
    const head = polar(center, start, radius);
    const door = borderPoint(context.size, descent.side, (descent.span[0] + descent.span[1]) / 2);
    const toward = Math.atan2(door[1] - center[1], door[0] - center[0]);
    // Round as far as falls `perTurn` a turn after the dive, then on to where the foot faces the doorway.
    const nominal = diveSweep + ((depth - dive) / perTurn) * Math.PI * 2;
    const sweep = sweepToward(start, nominal, toward, diveSweep + Math.PI);
    const fall = (depth - dive) / (sweep - diveSweep);
    const heightAt = (around: number) =>
        around < diveSweep ? (-dive * around) / diveSweep : -dive - (around - diveSweep) * fall;
    const stairTop = start + Math.PI;
    return {
        pad: { center: polar(head, start - Math.PI / 2, 0.9), radius: 1 },
        // The well, but for a landing before the stair's top step.
        well: [center, ...arcPath(center, well, stairTop, stairTop + Math.PI * 2 - landingSweep, 28)],
        gaps: [
            rectAround(polar(head, start - Math.PI / 2, 0.2), 0.7),
            ...[0.6, 1.2, 1.8, 2.4].map((out) => rectAround(polar(center, stairTop - 0.03, out), 0.35)),
        ],
        build: () => {
            addChuteColumn(context, center, depth, descent.side, stairTop);
            const material = 'heavenWhite';
            addCorkscrewSlide(context, {
                center,
                radius,
                start,
                sweep,
                heightAt,
                width,
                material,
                sideMaterial: 'hellBasalt',
            });
            addChuteLanding(context, center, descent, ways.look.guard);
        },
    };
};

/** The point on the chunk's border `along` the side `side`. */
const borderPoint = (size: number, side: Side, along: number): Vec2 => {
    const points: Record<Side, Vec2> = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] };
    return points[side];
};

/**
 * Lays a room over the clouds: cuts away the floor for the sky below, and lays the railed ways from every
 * opening at the floor, every stair's foot and every spiral's round terrace, as one slab traced round them
 * all: of white stone, or with `glass` of glass between terraces of stone. The middle of every way is kept
 * clear, and every other spot of floor is taken but what the room sets on its round terrace. The land lies
 * far below.
 */
const layWays = (context: ChunkContext, options: WayOptions = {}): Ways => {
    const { size } = context;
    context.floorHoles.push({ x0: 0, z0: 0, x1: size, z1: size });
    buildLandBelow(context.mesh, context.info, landStep, 0.6);
    const ways = planWays(context, stairLookFor(context), options);
    const spirals = ways.climbs.flatMap((climb) => (climb.kind === 'spiral' ? [climb] : []));
    const chute = options.chute && ways.hub ? planChute(context, ways, ways.hub) : undefined;
    const discs = [
        ...(ways.hub ? [ways.hub] : []),
        ...spirals.map((spiral): Disc => ({ center: spiral.center, radius: spiralReach + padRing })),
        ...(chute ? [chute.pad] : []),
    ];
    const terraces = unionOf(
        discs.map(
            ({ center, radius }): WayField =>
                (point) =>
                    distanceBetween(point, center) - radius,
        ),
    );
    const ground = unionOf([...ways.ribbons.map(ribbonField), terraces]);
    const well = chute?.well;
    const cut = well && polygonField(well);
    const field: WayField = cut ? (point) => Math.max(ground(point), -cut(point)) : ground;
    const stone: { material: MaterialKey; thickness: number; level: number } = {
        material: 'skyPaving',
        thickness: slabThickness,
        level: 0,
    };
    const chains = paveField(
        context,
        field,
        options.glass ? { ...stone, material: 'skyGlass', thickness: glass.thickness } : stone,
        well,
    );
    if (options.glass) {
        for (const ribbon of ways.ribbons) addPaneJoints(context, ribbon, terraces);
        if (discs.length) paveField(context, terraces, { ...stone, level: 0.02 });
    }
    const feet = [
        ...ways.climbs.flatMap((climb) => (climb.kind === 'flight' ? [expandRect(climb.ground, 0.02)] : [])),
        ...(chute?.gaps ?? []),
    ];
    for (const chain of chains)
        addPathGuard(context, chain, 0, { ...ways.look.guard, gaps: stretchesWithin(chain, feet) });
    borderGuards(context, mouthsOf(context), ways.look.guard);
    for (const climb of ways.climbs) climb.build();
    chute?.build();
    const lanes = ways.ribbons.flatMap(({ path }) => path.map((point) => rectAround(point, 0.5)));
    context.keptClear.push(...lanes, ...(well ? [expandRect(boundsOf(well), 0.3)] : []));
    context.placement.reserve({ x0: 0, z0: 0, x1: size, z1: size });
    return ways;
};

/** A free spot `radius` across on the round terrace, off the ways across it and clear of its spiral, or nothing. */
const terraceSpot = (context: ChunkContext, ways: Ways, radius: number): Vec2 | undefined => {
    const { random } = context;
    const { hub } = ways;
    if (!hub) return undefined;
    for (let attempt = 0; attempt < 12; attempt++) {
        const position = polar(
            hub.center,
            random.range(0, Math.PI * 2),
            Math.sqrt(random.next()) * (hub.radius - radius - 0.35),
        );
        const spot = rectAround(position, radius);
        if (context.isKeptClear(position, radius) || ways.spots.some((other) => rectsOverlap(spot, other))) continue;
        const onStairs = ways.climbs.some(
            (climb) => climb.kind === 'spiral' && distanceBetween(position, climb.center) < spiralReach + radius + 0.3,
        );
        if (onStairs) continue;

        ways.spots.push(spot);
        return position;
    }
    return undefined;
};

/**
 * Lamps of soft light and now and then a bench facing the middle, on the round terrace; or, with none, a
 * lamp or two by the rail along the way.
 */
const furnishWays = (context: ChunkContext, ways: Ways): void => {
    const { random } = context;
    const { hub } = ways;
    if (!hub) {
        const way = ways.ribbons[0];
        if (!way) return;
        for (const [index, at] of [0.3, 0.7].slice(0, random.integer(1, 2)).entries()) {
            const i = Math.round(at * (way.path.length - 2));
            const [a, b] = [way.path[i], way.path[i + 1]];
            const side = (index % 2 ? 1 : -1) * (Math.min(...way.halves) - 0.35);
            const position = polar(a, toward(a, b) + Math.PI / 2, side);
            addOrbLamp(context, { position, turns: 0 }, random.range(2.4, 3), glowOf(context));
        }
        return;
    }
    for (let lamp = random.integer(1, 2); lamp > 0; lamp--) {
        const position = terraceSpot(context, ways, 0.3);
        if (position) addOrbLamp(context, { position, turns: 0 }, random.range(2.4, 3), glowOf(context));
    }
    if (random.chance(0.6)) {
        const position = terraceSpot(context, ways, 1.1);
        if (position)
            addWhiteBench(context, {
                position,
                turns: turnsToward([hub.center[0] - position[0], hub.center[1] - position[1]]),
            });
    }
};

/**
 * A way over the clouds: railed white stone, or now and then glass with the sky beneath it, running long and
 * straight or sweeping in a long curve from opening to opening, the sea of cloud far below and a lamp of soft
 * light by the rail.
 */
const cloudWalk: Archetype = {
    zone: 'skyway',
    label: 'Path above the clouds',
    weight: 3,
    holdsOddities: false,
    build: (context) =>
        furnishWays(context, layWays(context, context.random.chance(glass.odds) ? { glass: true } : {})),
};

/**
 * A stair straight up into the sky, a slide beside it coming back down: to the next height; or, where there
 * is no higher way, a stairway to heaven climbing from a round terrace high over the ways to a gate of
 * light. A room built to climb.
 */
const skyStair: Archetype = {
    zone: 'skyway',
    label: 'Stair into the sky',
    weight: 0.8,
    connector: 1,
    holdsOddities: false,
    build: (context) =>
        furnishWays(context, layWays(context, raisedOpenings(context).length > 0 ? {} : { heavenward: true })),
};

/**
 * An island adrift in the sky: a round lawn in flower with a tree in blossom on it, its underside a cone of
 * rock hanging over the clouds, and ways of white stone sweeping out from it.
 */
const skyIsland: Archetype = {
    zone: 'skyway',
    label: 'Island in the sky',
    weight: 1.3,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh } = context;
        const ways = layWays(context, { hub: 3.4 });
        const { hub } = ways;
        if (!hub) return;
        const { center, radius } = hub;
        mesh.polygon('heavenLawn', arcPath(center, radius - 0.05, 0, Math.PI * 2, 40).slice(0, -1), 0.01, 'up');
        mesh.lathe(
            'canyonRockBuff',
            [center[0], -slabThickness, center[1]],
            [
                [radius, 0],
                [radius * 0.8, -1.2],
                [radius * 0.45, -3.4],
                [radius * 0.12, -6],
                [0, -6.6],
            ],
            12,
        );
        const tree = terraceSpot(context, ways, 1.2);
        if (tree)
            context.withFrame({ position: tree, turns: 0 }, () =>
                addBlossomTree(context, [0, 0], random.range(3.2, 4.2), random.chance(0.6) ? 'blossomPink' : 'blossom'),
            );
        for (let tuft = 0; tuft < 120; tuft++) {
            const point = polar(center, random.range(0, Math.PI * 2), Math.sqrt(random.next()) * (radius - 0.4));
            const spot = rectAround(point, 0.12);
            if (!ways.spots.some((other) => rectsOverlap(spot, other)) && !context.isKeptClear(point, 0.12))
                addGrassTuft(
                    context,
                    random,
                    point,
                    random.range(0.25, 0.5),
                    random.chance(0.7) ? 'flowerTuft' : 'grassTuft',
                );
        }
        furnishWays(context, ways);
    },
};

/**
 * A gate in the clouds: a white arch standing across the round terrace where the ways meet, and a rainbow
 * arching over all of it, its feet lost in the cloud below.
 */
const cloudGate: Archetype = {
    zone: 'skyway',
    label: 'Gate in the clouds',
    weight: 0.9,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const ways = layWays(context, { hub: 3.2 });
        const { hub } = ways;
        if (hub) {
            const way = ways.ribbons[0]?.path;
            const [dx, dz] = way ? [way[2][0] - way[0][0], way[2][1] - way[0][1]] : [1, 0];
            // The arch faces the first way in, so it walks straight through.
            const turns: QuarterTurns = Math.abs(dx) > Math.abs(dz) ? 0 : 1;
            const width = 4.2;
            const spot = rectAround(hub.center, turns === 0 ? 0.3 : width / 2, turns === 0 ? width / 2 : 0.3);
            ways.spots.push(spot);
            addArchway(
                context,
                { position: hub.center, turns, elevation: 0 },
                { width, height: 4.2, opening: 3, spring: 2.8, thickness: 0.4 },
            );
        }
        if (!fallen(context))
            addRainbow(context, [size / 2, -8, size / 2], random.range(14, 17), random.range(0, Math.PI));
        furnishWays(context, ways);
    },
};

/**
 * The slide into hell: the ways of hell on earth meet on a round terrace crowning a column of black rock, and
 * from beside it a slide winds down and down round the column, through the storm in the cloud, to a doorway
 * into hell far below. It stands only above a room of hell it can descend to.
 */
const hellChute: Archetype = {
    zone: 'fallenSky',
    label: 'The slide into hell',
    weight: 0,
    holdsOddities: false,
    descender: { weight: 4, drops: [13.5, 90], into: ['hell'] },
    build: (context) => furnishWays(context, layWays(context, { hub: chuteLook.hub, chute: true })),
};

/** Hell on earth: the same ways over the clouds, gone dark. Its gates stand with no rainbow over them. */
const fallenWalk: Archetype = { ...cloudWalk, zone: 'fallenSky', label: 'Path above the storm' };
const fallenStair: Archetype = { ...skyStair, zone: 'fallenSky', label: 'Stair into the red sky' };
const fallenGate: Archetype = { ...cloudGate, zone: 'fallenSky', label: 'Gate over the storm' };

export const skywayArchetypes = {
    cloudWalk,
    skyStair,
    skyIsland,
    cloudGate,
    fallenWalk,
    fallenStair,
    fallenGate,
    hellChute,
} satisfies Record<string, Archetype>;
