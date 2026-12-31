import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { stepCount } from '../../construction/elements/stairs';
import { clamp, middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectBetween, rectContains, rectsOverlap, subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { crossingOf } from './recipes';

/**
 * The plan of a room of the old town (`oldTown.ts`): lanes hardly wider than whoever walks them, each of which turns at
 * least twice on its way from a mouth to the yard in the middle and goes up or down in steps, and houses on all the rest.
 *
 * It is laid out square, and everything built by it is then bent by `bend`, so that no wall of the town is straight with another.
 */

/** Lengths in metres. */
export const laneConfig = {
    width: [1.2, 1.6],
    /** How deep a step is trodden; with the rise of any stair it makes them steep. */
    tread: 0.26,
    /** How far the middle of the town is bent out of the square, and over what length it sways from one side to the other. */
    bend: { reach: 0.5, wavelength: 11, fadesOver: 3 },
    /** The least there is of a house between two lanes. */
    between: 0.75,
    /** How wide and how deep a house is at the most. */
    house: [2.7, 4.3],
    /** The deepest a wide way in reaches before the houses close round it. */
    forecourt: 1.1,
    /** How many towns are tried, and how many ways to the yard from each mouth in each of them. */
    tries: 120,
    routes: 20,
} as const;

/** A piece of a lane: a flat stretch of it, or a run of steps from `from` to `to` going the way `ahead` points. */
export type LanePiece = { rect: Rect; onEnds: Vec2[] } & (
    | { kind: 'flat'; level: number }
    | { kind: 'steps'; from: number; to: number; start: Vec2; end: Vec2 }
);

/** Where a lane comes into the room: by which side, where along it, on what level, and the stretch of a wall left open for it. */
type Mouth = { side: Side; along: number; level: number; span: Vec2 | undefined };

export type TownPlan = {
    lanes: LanePiece[];
    houses: Rect[];
    yard: Rect;
    /** The level of the yard, which every lane climbs or falls to. */
    level: number;
};

const mouthsOf = (context: ChunkContext): Mouth[] =>
    sides.flatMap((side): Mouth[] => {
        const { shape, level } = context.info.edges[side];
        const span = openSpanOf(shape);
        if (!span) return [];

        return shape.kind === 'open'
            ? [{ side, along: clamp(crossingOf(context, side), 3.2, context.size - 3.2), level, span: undefined }]
            : [{ side, along: middleOfSpan(span), level, span }];
    });

/** A point `along` a side and `deep` into the room from it. */
const into = (side: Side, size: number, along: number, deep: number): Vec2 =>
    ({ n: [along, deep], s: [along, size - deep], w: [deep, along], e: [size - deep, along] })[side] as Vec2;

/** The corners of a lane from a mouth to the yard: straight in, aside, on, aside again, and into the yard by the side that faces it. */
const routeOf = (random: SeededRandom, size: number, { side, along }: Mouth, middle: Vec2): Vec2[] => {
    const isAcross = side === 'n' || side === 's';
    const [goalAlong, goal] = isAcross ? middle : [middle[1], middle[0]];
    const goalDeep = side === 'n' || side === 'w' ? goal : size - goal;
    const first = random.range(1.5, Math.max(1.6, goalDeep - 3.4));
    const second = random.range(first + 1.7, Math.max(first + 1.8, goalDeep - 1.4));
    const wander = clamp((along + goalAlong) / 2 + random.range(-4.2, 4.2), 1.3, size - 1.3);
    const corners: Vec2[] = random.chance(0.75)
        ? [
              [along, 0],
              [along, first],
              [wander, first],
              [wander, second],
              [goalAlong, second],
              [goalAlong, goalDeep],
          ]
        : [
              [along, 0],
              [along, second],
              [goalAlong, second],
              [goalAlong, goalDeep],
          ];
    return withoutDoubles(corners.map(([at, deep]) => into(side, size, at, deep)));
};

/** `points` without any that lies as good as where the one before it does. */
const withoutDoubles = (points: readonly Vec2[]): Vec2[] => {
    const kept: Vec2[] = [];
    for (const point of points) {
        const last = kept[kept.length - 1];
        if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.02) kept.push(point);
    }
    return kept;
};

/** A stretch of a route between two corners, `from` one `to` the other without the ground of the corners themselves. */
type Stretch = { from: Vec2; to: Vec2; long: number };

const stretchesOf = (route: readonly Vec2[], half: number): Stretch[] =>
    route.slice(1).map((end, index) => {
        const start = route[index];
        const whole = Math.hypot(end[0] - start[0], end[1] - start[1]);
        const way: Vec2 = [(end[0] - start[0]) / whole, (end[1] - start[1]) / whole];
        // The mouth has no corner, and keeps a pace of level ground to come in on.
        const [skipped, left] = [index ? half : 0.7, half];
        return {
            from: [start[0] + way[0] * skipped, start[1] + way[1] * skipped],
            to: [end[0] - way[0] * left, end[1] - way[1] * left],
            long: Math.max(0, whole - skipped - left),
        };
    });

const stepsIn = ({ long }: Stretch): number => Math.floor(long / laneConfig.tread);

/** The pieces of a lane down `route` from `level` to the `goal` of the yard, or undefined where it is too short to climb that far. */
const layLane = (route: readonly Vec2[], width: number, level: number, goal: number): LanePiece[] | undefined => {
    const half = width / 2;
    const stretches = stretchesOf(route, half);
    const needed = Math.abs(goal - level) < 0.02 ? 0 : stepCount(goal - level);
    const room = stretches.map(stepsIn);
    const total = room.reduce((sum, each) => sum + each, 0);
    if (total < needed) return undefined;

    const rise = needed ? (goal - level) / needed : 0;
    const pieces: LanePiece[] = [];
    let [at, left] = [level, needed];
    for (const [index, stretch] of stretches.entries()) {
        const { from, to, long } = stretch;
        const [start, end] = [route[index], route[index + 1]];
        const later = room.slice(index + 1).reduce((sum, each) => sum + each, 0);
        const share = Math.round((needed * room[index]) / Math.max(1, total));
        const steps = clamp(share, Math.max(0, left - later), Math.min(left, room[index]));
        const isUpright = Math.abs(start[0] - end[0]) < 0.01;
        const wide = (a: Vec2, b: Vec2): Rect =>
            isUpright ? expandAcross(rectBetween(a, b), half, 0) : expandAcross(rectBetween(a, b), 0, half);
        const way: Vec2 = long > 0 ? [(to[0] - from[0]) / long, (to[1] - from[1]) / long] : [0, 0];
        const run = steps * laneConfig.tread;
        const foot: Vec2 = [from[0] + way[0] * (long - run) * 0.5, from[1] + way[1] * (long - run) * 0.5];
        const head: Vec2 = [foot[0] + way[0] * run, foot[1] + way[1] * run];
        if (index === 0) pieces.push({ kind: 'flat', level: at, rect: wide(start, foot), onEnds: [foot] });
        else
            pieces.push({
                kind: 'flat',
                level: at,
                rect: joined(rectAround(start, half), wide(start, foot)),
                onEnds: [foot],
            });
        if (steps) {
            const next = at + rise * steps;
            pieces.push({
                kind: 'steps',
                from: at,
                to: next,
                start: foot,
                end: head,
                rect: wide(foot, head),
                onEnds: [foot, head],
            });
            at = next;
        }
        pieces.push({ kind: 'flat', level: at, rect: joined(rectAround(end, half), wide(head, end)), onEnds: [head] });
        left -= steps;
    }
    return pieces;
};

const expandAcross = ({ x0, z0, x1, z1 }: Rect, byX: number, byZ: number): Rect => ({
    x0: x0 - byX,
    z0: z0 - byZ,
    x1: x1 + byX,
    z1: z1 + byZ,
});

const joined = (a: Rect, b: Rect): Rect => ({
    x0: Math.min(a.x0, b.x0),
    z0: Math.min(a.z0, b.z0),
    x1: Math.max(a.x1, b.x1),
    z1: Math.max(a.z1, b.z1),
});

/** What of a lane lies outside a rect. */
const outsideOf = (lane: readonly LanePiece[], area: Rect): Rect[] =>
    lane.flatMap(({ rect }) => subtractRects(rect, [area])).filter((rect) => !isSliver(rect));

/** Whether a lane keeps a house's breadth off every other but round the yard they all come to, and there does not run into one. */
const keepsOff = (lane: readonly LanePiece[], others: readonly LanePiece[], yard: Rect): boolean => {
    const { between } = laneConfig;
    const round = expandRect(yard, between);
    const [far, near] = [outsideOf(others, round), outsideOf(others, yard)];
    return (
        outsideOf(lane, round).every((part) => !far.some((other) => rectsOverlap(expandRect(part, between), other))) &&
        outsideOf(lane, yard).every((part) => !near.some((other) => rectsOverlap(part, other)))
    );
};

/** Whether a piece of a lane is flat and on a `level`, as whatever runs into the yard must be. */
const liesAt = (piece: LanePiece, level: number): boolean =>
    piece.kind === 'flat' && Math.abs(piece.level - level) < 0.01;

/** Whether a lane never comes so near to where it has been that no house would stand between. */
const keepsOffItself = (route: readonly Vec2[], width: number): boolean => {
    const runs = route.slice(1).map((end, index) => expandRect(rectBetween(route[index], end), width / 2));
    return runs.every((run, index) =>
        runs.slice(index + 2).every((other) => !rectsOverlap(expandRect(run, laneConfig.between * 0.6), other)),
    );
};

const isSliver = ({ x0, z0, x1, z1 }: Rect): boolean => x1 - x0 < 0.02 || z1 - z0 < 0.02;

/** The ground before a doorway wider than a lane, so that no house stands across it. */
const forecourtOf = (size: number, { side, span, level, along }: Mouth, half: number): LanePiece[] => {
    if (!span || (span[1] - span[0]) / 2 <= half) return [];

    const deep = Math.min(laneConfig.forecourt, 0.5);
    const rect = rectBetween(into(side, size, span[0], 0), into(side, size, span[1], deep));
    return [{ kind: 'flat', level, rect, onEnds: [into(side, size, along, deep)] }];
};

export type TownStyle = {
    /** Half the breadth of the yard in the middle, between these. */
    yard: Vec2;
    /** How high over the lowest mouth the yard may lie, where all are level. */
    hill: Vec2;
};

/** Lays the lanes of a room, or gives up where its doorways lie too far one over another for any lane as short as these to climb. */
export const planLanes = (
    context: ChunkContext,
    { yard: yardReach, hill }: TownStyle,
): Omit<TownPlan, 'houses'> | undefined => {
    const { random, size } = context;
    const mouths = mouthsOf(context);
    const [lowest, highest] = [
        Math.min(...mouths.map(({ level }) => level)),
        Math.max(...mouths.map(({ level }) => level)),
    ];
    for (let attempt = 0; attempt < laneConfig.tries; attempt++) {
        // The longer nothing fits, the narrower and the more level the town is tried.
        const ease = attempt / laneConfig.tries;
        const width = random.range(
            laneConfig.width[0],
            laneConfig.width[0] + (laneConfig.width[1] - laneConfig.width[0]) * (1 - ease),
        );
        const middle: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const yard = rectAround(middle, random.range(...yardReach), random.range(...yardReach));
        const level =
            highest - lowest > 0.05
                ? random.range(lowest, highest)
                : lowest + random.range(hill[0] * (1 - ease), hill[1] * (1 - ease * 0.8));
        const lanes: LanePiece[] = [];
        const fits = mouths.every((mouth) => {
            for (let route = 0; route < laneConfig.routes; route++) {
                // A lane ends at the rim of the yard, which it would otherwise climb about in.
                const way = shortened(routeOf(random, size, mouth, middle), yard);
                const lane = keepsOffItself(way, width) ? layLane(way, width, mouth.level, level) : undefined;
                if (!lane) continue;

                if (lane.some((piece) => rectsOverlap(piece.rect, yard) && !liesAt(piece, level))) continue;

                const whole = [...forecourtOf(size, mouth, width / 2), ...lane];
                if (!keepsOff(whole, lanes, yard)) continue;

                lanes.push(...whole);
                return true;
            }
            return false;
        });
        if (fits) return { lanes: [...lanes, { kind: 'flat', level, rect: yard, onEnds: [] }], yard, level };
    }
    return undefined;
};

/** `route` cut off where it first comes into the yard. */
const shortened = (route: readonly Vec2[], yard: Rect): Vec2[] => {
    const cut: Vec2[] = [route[0]];
    for (const [index, end] of route.slice(1).entries()) {
        const start = route[index];
        const long = Math.hypot(end[0] - start[0], end[1] - start[1]);
        const steps = Math.ceil(long / 0.05);
        for (let step = 1; step <= steps; step++) {
            const point: Vec2 = [
                start[0] + ((end[0] - start[0]) * step) / steps,
                start[1] + ((end[1] - start[1]) * step) / steps,
            ];
            if (rectContains(yard, point)) return [...cut, point];
        }
        cut.push(end);
    }
    return cut;
};

/** How a length is cut into houses, none broader than they come and no two alike. */
const cuts = (random: SeededRandom, from: number, to: number): Vec2[] => {
    const [least, most] = laneConfig.house;
    const count = Math.max(1, Math.round((to - from) / random.range(least, most)));
    const weights = Array.from({ length: count }, () => random.range(0.75, 1.25));
    const whole = weights.reduce((sum, weight) => sum + weight, 0);
    let at = from;
    return weights.map((weight): Vec2 => {
        const start = at;
        at += ((to - from) * weight) / whole;
        return [start, at];
    });
};

/** The houses that stand on all of the room its lanes leave. */
export const planHouses = ({ random, size }: ChunkContext, lanes: readonly LanePiece[]): Rect[] =>
    subtractRects(
        { x0: 0, z0: 0, x1: size, z1: size },
        lanes.map(({ rect }) => rect),
    )
        .filter((rect) => !isSliver(rect))
        .flatMap(({ x0, z0, x1, z1 }) =>
            cuts(random, x0, x1).flatMap(([fromX, toX]) =>
                cuts(random, z0, z1).map(([fromZ, toZ]): Rect => ({ x0: fromX, z0: fromZ, x1: toX, z1: toZ })),
            ),
        );

/** The level of the lane at a point of the plan, or undefined where a house stands. */
export const laneLevel = (lanes: readonly LanePiece[], point: Vec2): number | undefined => {
    let found: number | undefined;
    for (const piece of lanes) {
        if (!rectContains(piece.rect, point)) continue;

        const level = piece.kind === 'flat' ? piece.level : levelOnSteps(piece, point);
        found = found === undefined ? level : Math.max(found, level);
    }
    return found;
};

const levelOnSteps = ({ start, end, from, to }: Extract<LanePiece, { kind: 'steps' }>, [x, z]: Vec2): number => {
    const [dx, dz] = [end[0] - start[0], end[1] - start[1]];
    const share = ((x - start[0]) * dx + (z - start[1]) * dz) / (dx * dx + dz * dz);
    return from + (to - from) * clamp(share, 0, 1);
};

/** Where a point of the plan really lies, once the town is bent. The edges of the room stay where they are. */
export const bendOf = ({ size, info }: ChunkContext): ((point: Vec2) => Vec2) => {
    const { reach, wavelength, fadesOver } = laneConfig.bend;
    const seed = hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'old town');
    return ([x, z]) => {
        const inside = clamp(Math.min(x, z, size - x, size - z) / fadesOver, 0, 1);
        const by = (axis: number) => valueNoise(x / wavelength, z / wavelength, hash(seed, axis)) * reach * 2 * inside;
        const within = (value: number) => clamp(value, 0, size);
        return [within(x + clamp(by(0), -reach, reach)), within(z + clamp(by(1), -reach, reach))];
    };
};
