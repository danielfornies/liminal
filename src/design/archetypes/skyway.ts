import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { type RaisedOpening, raisedOpenings, wallFrame } from '../../construction/elements/levels';
import {
    addPathGuard,
    addSlab,
    arcPath,
    type GuardOptions,
    orientedRect,
    polar,
} from '../../construction/elements/organic';
import { addFlight, addSpiralStair, flightLength } from '../../construction/elements/stairs';
import { traceField, type WayField, wallNormal } from '../../construction/elements/sweep';
import { addGrassTuft } from '../../construction/props/groundCover';
import {
    addArchway,
    addBillow,
    addGateOfLight,
    addOrbLamp,
    addRainbow,
    addWhiteBench,
} from '../../construction/props/heavenProps';
import { addBlossomTree } from '../../construction/props/sacredProps';
import { boundsOf, closestOnSegment, distanceBetween, pointInPolygon } from '../../shared/geometry';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectContains, rectsOverlap } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { landHeight } from '../elevation';
import { type StairLook, stairLookFor } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { crossingOf, turnsToward } from './recipes';

/**
 * Above the Clouds: the floor gives way, and ways of white stone cross the air on railed slabs, in long
 * straights and long sweeping curves from opening to opening, meeting on a round terrace where three or
 * more come together. A deck of cumulus floats at one height over the flower hills, so the ways, climbing
 * from the hills, pass under it, up through it and out over a sea of cloud. Where the way climbs, a white
 * spiral winds up round a gilt pole on a round terrace, and a straight bridge carries on to the next height.
 */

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
/** Up to this rise, a straight flight climbs to a raised opening instead of a spiral. */
const flightRise = 2.8;
/** The round terrace where three ways or more meet, unless the room asks for a larger one. */
const hubRadius = 2.2;
/** How far past a mouth a way's line runs on, so it crosses the border square. */
const runOn = 1.2;
/** How high over the land the base of the deck of cloud floats. */
const deckAbove = 10;
/** How far apart the deck's billows stand, and the land's corners under it. */
const billowSpacing = 3.2;
const landStep = 2;
/** The headroom kept free of cloud over the ways and climbs, above the highest floor they reach. */
const cloudHeadroom = 3.4;
const slabThickness = 0.5;

/** An opening at the floor, and where across it the way meets it. */
type Mouth = { side: Side; along: number; half: number };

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
 * A way up from the floor: a straight flight from a way's end, or a spiral standing on a round terrace, its
 * bridge or landing high in the air (`aloft`) and the height the cloud must clear over it (`top`).
 */
type Climb =
    | { kind: 'flight'; end: WayEnd; ground: Rect; top: number; build: () => void }
    | { kind: 'spiral'; center: Vec2; aloft: Rect; top: number; build: () => void };

type Spiral = Extract<Climb, { kind: 'spiral' }>;

/** A room's ways over the clouds: where they meet, if anywhere, its ways, its climbs and what stands on it. */
type Ways = { hub?: Disc; ribbons: Ribbon[]; climbs: Climb[]; look: StairLook; spots: Rect[] };

/** What a room over the clouds asks of its ways: a round terrace that large, or a stair to nowhere that high. */
type WayOptions = { hub?: number; nowhere?: number };

const alongOf = (context: ChunkContext, side: Side, span: Vec2): number =>
    context.info.edges[side].shape.kind === 'open' ? crossingOf(context, side) : (span[0] + span[1]) / 2;

/** The openings at the floor, each with the way's half width as far as the opening allows. */
const mouthsOf = (context: ChunkContext): Mouth[] =>
    sides.flatMap((side) => {
        const edge = context.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (!span || edge.level > 0.05) return [];
        const half = edge.shape.kind === 'open' ? wayHalf : Math.min(wayHalf, (span[1] - span[0]) / 2 - 0.05);
        return [{ side, along: alongOf(context, side, span), half }];
    });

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
const mouthEnd = (context: ChunkContext, { side, along, half }: Mouth): WayEnd => {
    const { size } = context;
    const point: Vec2 = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] }[side] as Vec2;
    return { point, heading: wallFrame(side).heading + Math.PI, half, stops: false };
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

/** A straight flight up to `opening`: a landing from the opening in a little way, and the steps coming down from it straight into the room. */
const flightTo = (context: ChunkContext, opening: RaisedOpening, look: StairLook): Climb => {
    const frame = wallFrame(opening.side);
    const along = alongOf(context, opening.side, opening.span);
    const half = stairWidth / 2;
    const landing = 0.9;
    const foot = landing + flightLength(opening.level);
    return {
        kind: 'flight',
        end: { point: frame.point(along, foot), heading: frame.heading + Math.PI, half: wayHalf, stops: true },
        ground: frame.rect([along - half, along + half], [0, foot]),
        top: opening.level,
        build: () => {
            addSlab(
                context,
                frame.outline([along - half, along + half], [-worldConfig.wallHalfThickness, landing]),
                opening.level,
                {
                    thickness: 0.3,
                    material: 'skyPaving',
                    sideMaterial: 'heavenWhite',
                    guard: look.guard,
                    openEdges: [0, 2],
                },
            );
            addFlight(context, {
                start: frame.point(along, landing),
                heading: frame.heading,
                width: stairWidth,
                from: opening.level,
                to: 0,
                material: look.material,
                sideMaterial: look.sideMaterial,
                support: { kind: 'floating' },
                left: look.guard,
                right: look.guard,
                finish: look.finish,
            });
        },
    };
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
 * Every place a spiral could stand to wind up to `opening`, its bridge running straight from its head to
 * the opening: the farthest out into the room first, the nearest its wall last.
 */
const spiralsTo = (context: ChunkContext, opening: RaisedOpening, look: StairLook): Spiral[] => {
    const { size } = context;
    const frame = wallFrame(opening.side);
    const along = alongOf(context, opening.side, opening.span);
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
                    top: opening.level,
                    build: () => {
                        windUp(
                            context,
                            look,
                            center,
                            frame.point(along, depth),
                            opening.level,
                            frame.heading + Math.PI,
                        );
                        addSlab(
                            context,
                            frame.outline([along - half, along + half], [-worldConfig.wallHalfThickness, depth]),
                            opening.level,
                            {
                                thickness: 0.3,
                                material: 'skyPaving',
                                sideMaterial: 'heavenWhite',
                                guard: look.guard,
                                openEdges: [0, 2],
                            },
                        );
                    },
                },
            ];
        }),
    );
};

/**
 * A white stair winding up round a gilt pole from the middle of the chunk into the sky, and a straight way
 * on from its head out into the air, a gate of light at its end.
 */
const stairToNowhere = (context: ChunkContext, look: StairLook, level: number): Spiral => {
    const { random, size } = context;
    const center: Vec2 = [size / 2, size / 2];
    const angle = (random.integer(0, 3) * Math.PI) / 2;
    const top = polar(center, angle, walkingLine);
    const heading = angle + random.pick([1, -1]) * (Math.PI / 2);
    const length = 6;
    const bridge = orientedRect(top, heading, length, stairWidth);
    const gate = polar(top, heading, length - 0.5);
    const across: Vec2 = [-Math.sin(heading), Math.cos(heading)];
    return {
        kind: 'spiral',
        center,
        aloft: expandRect(boundsOf(bridge), 1),
        top: level + 4.5,
        build: () => {
            windUp(context, look, center, top, level, heading);
            addSlab(context, bridge, level, {
                thickness: 0.3,
                material: 'skyPaving',
                sideMaterial: 'heavenWhite',
                guard: look.guard,
                openEdges: [3],
            });
            addGateOfLight(context, { position: gate, turns: turnsToward(across), elevation: level });
        },
    };
};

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
 * Whether the middle of every way keeps off every spiral's steps and every flight it does not end at, and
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
            return climbs.every((climb) =>
                climb.kind === 'spiral'
                    ? distanceBetween(point, climb.center) > spiralReach + 0.3
                    : cuts.some((cut) => cut.point === climb.end.point) ||
                      !rectContains(expandRect(climb.ground, 0.5), point),
            );
        });
    });
};

/** Whether `spiral` stands clear of the climbs already placed and of the first few metres of every mouth's way. */
const spiralFits = (context: ChunkContext, spiral: Spiral, placed: readonly Climb[], mouths: readonly Mouth[]) => {
    const steps = rectAround(spiral.center, spiralReach + 0.3);
    if (mouths.some(({ side, along, half }) => rectsOverlap(steps, stripRect(context, side, along, half, 3))))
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
 * The ways and climbs to try, best first: the spiral up to the highest opening at each place it can stand,
 * the others where they first fit beside it.
 */
const climbPlans = (
    context: ChunkContext,
    look: StairLook,
    mouths: readonly Mouth[],
    flights: readonly Climb[],
    options: WayOptions,
): Spiral[][] => {
    if (options.nowhere !== undefined) return [[stairToNowhere(context, look, options.nowhere)]];
    const [first, ...rest] = raisedOpenings(context)
        .filter((opening) => opening.level > flightRise)
        .map((opening) => spiralsTo(context, opening, look));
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

/** Lays out a room's ways and climbs: the first plan whose ways fit, or the first of all where none does. */
const planWays = (context: ChunkContext, look: StairLook, options: WayOptions): Ways => {
    const { size } = context;
    const mouths = mouthsOf(context);
    const flights = raisedOpenings(context)
        .filter((opening) => opening.level <= flightRise)
        .map((opening) => flightTo(context, opening, look));
    const ends = [
        ...mouths.map((mouth) => mouthEnd(context, mouth)),
        ...flights.flatMap((flight) => (flight.kind === 'flight' ? [flight.end] : [])),
    ];
    const middle = size / 2;
    const hubs = [
        [0, 0],
        [1.5, 0],
        [-1.5, 0],
        [0, 1.5],
        [0, -1.5],
    ].map(([dx, dz]): Disc => ({ center: [middle + dx, middle + dz], radius: options.hub ?? hubRadius }));
    const tries = climbPlans(context, look, mouths, flights, options).flatMap((spirals) => {
        const climbs = [...flights, ...spirals];
        if (spirals.length && options.hub === undefined)
            return [{ ribbons: connect(ends, spirals, spirals[0]), climbs }];
        if (ends.length === 2 && !spirals.length && options.hub === undefined)
            return [{ ribbons: connect(ends, spirals, undefined), climbs }];
        return hubs.map((hub) => ({ hub, ribbons: connect(ends, spirals, hub), climbs }));
    });
    const chosen = tries.find((each) => waysFit(context, each.ribbons, each.climbs)) ?? tries[0];
    return { ...chosen, look, spots: [] };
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

/** How high the land lies under the chunk-local point `point`, from this chunk's floor. */
const landBelow = (context: ChunkContext, [x, z]: Vec2): number => {
    const [ox, oz] = context.origin;
    return landHeight(context.info.worldSeed, [ox + x, oz + z]) - context.info.elevation;
};

/** The flower hills far below, where they show through the gaps in the cloud, rolling on from chunk to chunk. */
const landUnder = (context: ChunkContext): void => {
    const { size, mesh } = context;
    const at = (x: number, z: number): [number, number, number] => [x, Math.min(landBelow(context, [x, z]), -0.6), z];
    const up: [number, number, number] = [0, 1, 0];
    for (let x = 0; x < size; x += landStep)
        for (let z = 0; z < size; z += landStep)
            mesh.smoothQuad(
                'heavenLawn',
                [at(x, z), at(x + landStep, z), at(x + landStep, z + landStep), at(x, z + landStep)],
                [up, up, up, up],
            );
};

/**
 * The deck of cloud: billows of cumulus with their bases at one height over the land, laid out on a grid
 * over the whole world so the deck runs on from chunk to chunk, broken by gaps that wander through it. No
 * billow stands over `clear` below `top`, so the ways and climbs pass through the cloud in the open. Each
 * billow draws from a stream of its own, so the room's own is left alone.
 */
const cloudDeck = (context: ChunkContext, clear: readonly Rect[], top: number): void => {
    const { size } = context;
    const { worldSeed } = context.info;
    const [ox, oz] = context.origin;
    const gaps = hash(worldSeed, 'cloud gaps');
    const first = (origin: number) => Math.ceil(origin / billowSpacing);
    for (let i = first(ox); i * billowSpacing < ox + size; i++)
        for (let j = first(oz); j * billowSpacing < oz + size; j++) {
            const thickness = valueNoise((i * billowSpacing) / 26, (j * billowSpacing) / 26, gaps);
            if (thickness < -0.3) continue;

            const random = new SeededRandom(hash(worldSeed, 'billow', i, j));
            const point: Vec2 = [
                i * billowSpacing - ox + random.range(0, billowSpacing),
                j * billowSpacing - oz + random.range(0, billowSpacing),
            ];
            const across = random.range(3.6, 5.6) * (0.75 + 0.25 * Math.min(1, thickness + 0.3));
            const base = landBelow(context, point) + deckAbove + random.range(-0.5, 0.5);
            const reaches = base < top && base + across > -1.2;
            const footprint = rectAround(point, across * 0.55);
            if (reaches && clear.some((rect) => rectsOverlap(rect, footprint))) continue;

            addBillow(context, random, [point[0], base, point[1]], across);
        }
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
        if (edge.neighbor.zone === 'skyway' && Math.abs(edge.rise) < 0.05) continue;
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
            .map(({ along, half }): Vec2 => [along - half, along + half]);
        guardLine(context, line, gaps, guard);
    }
};

/**
 * Lays a room over the clouds: cuts away the floor for the sea of cloud below, and lays the railed ways
 * from every opening at the floor, every flight's foot and every spiral's round terrace, as one slab of
 * white stone traced round them all. The middle of every way is kept clear, and every other spot of floor
 * is taken but what the room sets on its round terrace. The land lies far below, and the deck of cloud over
 * it leaves the ways and climbs open to the sky.
 */
const layWays = (context: ChunkContext, options: WayOptions = {}): Ways => {
    const { size } = context;
    context.floorHoles.push({ x0: 0, z0: 0, x1: size, z1: size });
    landUnder(context);
    const ways = planWays(context, stairLookFor(context), options);
    const spirals = ways.climbs.flatMap((climb) => (climb.kind === 'spiral' ? [climb] : []));
    const discs = [
        ...(ways.hub ? [ways.hub] : []),
        ...spirals.map((spiral): Disc => ({ center: spiral.center, radius: spiralReach + padRing })),
    ];
    const fields = [
        ...ways.ribbons.map(ribbonField),
        ...discs.map(
            ({ center, radius }): WayField =>
                (point) =>
                    distanceBetween(point, center) - radius,
        ),
    ];
    const field: WayField = (point) =>
        fields.reduce((nearest, each) => Math.min(nearest, each(point)), Number.POSITIVE_INFINITY);
    const chains = traceField(field).filter((chain) => chain.length > 1);
    for (const outline of outlinesOf(context, chains, field))
        addSlab(context, outline, 0, {
            thickness: slabThickness,
            material: 'skyPaving',
            sideMaterial: 'heavenWhite',
            guard: false,
        });
    const feet = ways.climbs.flatMap((climb) => (climb.kind === 'flight' ? [expandRect(climb.ground, 0.02)] : []));
    for (const chain of chains)
        addPathGuard(context, chain, 0, { ...ways.look.guard, gaps: stretchesWithin(chain, feet) });
    borderGuards(context, mouthsOf(context), ways.look.guard);
    for (const climb of ways.climbs) climb.build();
    const lanes = ways.ribbons.flatMap(({ path }) => path.map((point) => rectAround(point, 0.5)));
    context.keptClear.push(...lanes);
    const clear = [
        ...ways.ribbons.flatMap(({ path, halves }) => path.map((point) => rectAround(point, Math.max(...halves)))),
        ...discs.map(({ center, radius }) => rectAround(center, radius)),
        ...ways.climbs.flatMap((climb) => (climb.kind === 'flight' ? [climb.ground] : [climb.aloft])),
    ];
    const top = Math.max(0, ...ways.climbs.map((climb) => climb.top)) + cloudHeadroom;
    cloudDeck(
        context,
        clear.map((each) => expandRect(each, 0.4)),
        top,
    );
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
            addOrbLamp(context, { position, turns: 0 }, random.range(2.4, 3));
        }
        return;
    }
    for (let lamp = random.integer(1, 2); lamp > 0; lamp--) {
        const position = terraceSpot(context, ways, 0.3);
        if (position) addOrbLamp(context, { position, turns: 0 }, random.range(2.4, 3));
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
 * A way over the clouds: railed white stone running long and straight, or sweeping in a long curve, from
 * opening to opening, the sea of cloud heaped far below and a lamp of soft light by the rail.
 */
const cloudWalk: Archetype = {
    zone: 'skyway',
    label: 'Path above the clouds',
    weight: 3,
    holdsOddities: false,
    build: (context) => furnishWays(context, layWays(context)),
};

/**
 * A white stair winding up round a gilt pole into the sky, from a round terrace over the clouds to a bridge
 * that carries on to the next height; or, where there is no higher way, out along a way in the air to a
 * gate of light. A room built to climb.
 */
const skyStair: Archetype = {
    zone: 'skyway',
    label: 'Stair into the sky',
    weight: 0.8,
    connector: 1,
    holdsOddities: false,
    build: (context) => {
        const level = context.random.pick([9, 11.25, 13.5]);
        const climbs = raisedOpenings(context).length > 0;
        furnishWays(context, layWays(context, climbs ? {} : { nowhere: level }));
    },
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
        addRainbow(context, [size / 2, -8, size / 2], random.range(14, 17), random.range(0, Math.PI));
        furnishWays(context, ways);
    },
};

export const skywayArchetypes = { cloudWalk, skyStair, skyIsland, cloudGate } satisfies Record<string, Archetype>;
