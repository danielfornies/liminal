import { pointInPolygon } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectSize } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { signedArea } from '../MeshBatcher';
import { offsetPath } from './organic';
import { bridgeAcross, drawFreeOutline, type freeFamilies, poolFrame } from './poolOutlines';

/**
 * The outline of a pool's water, always inside the rect it is given. A `box` is the rect with its corners
 * rounded and perhaps one corner left out as deck, so the water turns an L. A `free` outline is drawn
 * freehand (`poolOutlines.ts`): ends rounded off, bays, an hourglass, a kidney.
 */
export type PoolPlan =
    | {
          kind: 'box';
          /** How far its outer corners round off, in metres. */
          corner: number;
          /** The corner of the rect left out as deck: a rect sharing one corner with it. */
          notch?: Rect;
      }
    | { kind: 'free'; water: Vec2[] };

/** A little arched bridge over the water, `width` wide, from one stretch of deck to the other. */
export type PoolBridge = { from: Vec2; to: Vec2; width: number };

/**
 * How a pool departs from a plain tiled box: its outline, a shallow end that slopes away to the deep, and
 * a bridge over its waist.
 */
export type PoolShape = {
    plan: PoolPlan;
    /**
     * Shallow along the wall at `side`, `depth` deep out to `reach` metres from that wall, then sloping
     * down to the pool's full depth by `slope` metres.
     */
    shallow?: { side: Side; depth: number; reach: number; slope: number };
    bridge?: PoolBridge;
};

/** Whether a shape is anything but a plain box. */
export const isShaped = ({ plan, shallow }: PoolShape): boolean =>
    plan.kind === 'free' || plan.corner > 0 || !!plan.notch || !!shallow;

/** The rect's corners, north-west first, going round by north-east. */
const rectCorners = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** The sides each corner of {@link rectCorners} touches. */
const cornerSides: readonly [Side, Side][] = [
    ['n', 'w'],
    ['n', 'e'],
    ['s', 'e'],
    ['s', 'w'],
];

/** The corners of the water's outline before it is rounded: the rect, with the notch's corner turned in. */
export const poolCorners = (rect: Rect, notch?: Rect): Vec2[] => {
    const corners = rectCorners(rect);
    if (!notch) return corners;

    const index = corners.findIndex(([x, z]) => rectCorners(notch).some(([nx, nz]) => nx === x && nz === z));
    const [x, z] = corners[index];
    const inner: Vec2 = [x === rect.x0 ? notch.x1 : notch.x0, z === rect.z0 ? notch.z1 : notch.z0];
    const towards = (other: Vec2): Vec2 => (other[0] === x ? [x, inner[1]] : [inner[0], z]);
    const before = corners[(index + 3) % 4];
    const after = corners[(index + 1) % 4];
    return [...corners.slice(0, index), towards(before), inner, towards(after), ...corners.slice(index + 1)];
};

const arcSegments = 4;

const normalize = ([x, z]: Vec2): Vec2 => {
    const length = Math.hypot(x, z) || 1;
    return [x / length, z / length];
};

/**
 * The outline through `corners` (axis-aligned) pushed `offset` outwards, its convex corners rounded to
 * `convex` and its concave ones to `concave`, before the push. Every corner has as many arc points, so two
 * outlines of the same corners pair up point by point.
 */
export const roundedOutline = (corners: readonly Vec2[], [convex, concave]: Vec2, offset: number): Vec2[] => {
    const turning = signedArea(corners) > 0 ? 1 : -1;
    const count = corners.length;
    const edge = (from: Vec2, to: Vec2) => Math.hypot(to[0] - from[0], to[1] - from[1]);
    return corners.flatMap((point, index): Vec2[] => {
        const before = corners[(index + count - 1) % count];
        const after = corners[(index + 1) % count];
        const incoming = normalize([point[0] - before[0], point[1] - before[1]]);
        const outgoing = normalize([after[0] - point[0], after[1] - point[1]]);
        const outwardOf = ([dx, dz]: Vec2): Vec2 => [dz * turning, -dx * turning];
        const [a, b] = [outwardOf(incoming), outwardOf(outgoing)];
        const isConvex = (incoming[0] * outgoing[1] - incoming[1] * outgoing[0]) * turning > 0;
        const room = Math.min(edge(before, point), edge(point, after)) / 2 - 0.02;
        const radius = Math.max(0, Math.min(isConvex ? convex : concave, room));
        const toward = isConvex ? -1 : 1;
        const center: Vec2 = [point[0] + toward * radius * (a[0] + b[0]), point[1] + toward * radius * (a[1] + b[1])];
        // A concave corner pushed out further than it rounds comes to a point.
        if (!isConvex && radius <= offset) {
            const sharp: Vec2 = [point[0] + offset * (a[0] + b[0]), point[1] + offset * (a[1] + b[1])];
            return Array.from({ length: arcSegments + 1 }, (): Vec2 => sharp);
        }
        const reach = isConvex ? radius + offset : radius - offset;
        const flip = ([x, z]: Vec2): Vec2 => [-x, -z];
        const [start, end] = isConvex ? [a, b] : [flip(a), flip(b)];
        const [from, to] = [Math.atan2(start[1], start[0]), Math.atan2(end[1], end[0])];
        const sweep = Math.atan2(Math.sin(to - from), Math.cos(to - from));
        return Array.from({ length: arcSegments + 1 }, (_, step): Vec2 => {
            const angle = from + (sweep * step) / arcSegments;
            return [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
        });
    });
};

/** The water's outline, and the coping's outer edge `coping` beyond it, point for point. */
export const poolOutlines = (rect: Rect, plan: PoolPlan, coping: number): { water: Vec2[]; rim: Vec2[] } => {
    if (plan.kind === 'box') {
        const corners = poolCorners(rect, plan.notch);
        const radii: Vec2 = [plan.corner, coping];
        return { water: roundedOutline(corners, radii, 0), rim: roundedOutline(corners, radii, coping) };
    }
    // Left of the outline's way round is inside where it runs round with growing angle.
    const outward = signedArea(plan.water) > 0 ? -coping : coping;
    return { water: plan.water, rim: offsetPath(plan.water, outward, true) };
};

/** A point `inward` metres into the pool from its wall at `side`, `along` that wall's axis. */
export const poolPoint = (rect: Rect, side: Side, along: number, inward: number): Vec2 => {
    switch (side) {
        case 'n':
            return [along, rect.z0 + inward];
        case 's':
            return [along, rect.z1 - inward];
        case 'w':
            return [rect.x0 + inward, along];
        case 'e':
            return [rect.x1 - inward, along];
    }
};

/** How far a point lies from the wall of `rect` at `side`, into the rect. */
export const distanceFromWall = (rect: Rect, side: Side, [x, z]: Vec2): number =>
    side === 'n' ? z - rect.z0 : side === 's' ? rect.z1 - z : side === 'w' ? x - rect.x0 : rect.x1 - x;

/**
 * The part of `outline` from `near` to `far` metres off the wall at `side`, by clipping it to that band.
 * The outline must cross each line of the band no more than twice, as every drawn shape does along its length.
 */
export const clipToBand = (outline: readonly Vec2[], rect: Rect, side: Side, [near, far]: Vec2): Vec2[] => {
    const clip = (points: readonly Vec2[], inside: (point: Vec2) => number): Vec2[] =>
        points.flatMap((point, index) => {
            const next = points[(index + 1) % points.length];
            const [a, b] = [inside(point), inside(next)];
            const kept: Vec2[] = a >= 0 ? [point] : [];
            if (a >= 0 !== b >= 0) {
                const t = a / (a - b);
                kept.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]);
            }
            return kept;
        });
    const nearSide = clip(outline, (point) => distanceFromWall(rect, side, point) - near);
    return clip(nearSide, (point) => far - distanceFromWall(rect, side, point));
};

/** What a drawn shape must leave as it is: the entry steps' wall, lane lines, ladders and the coping. */
export type ShapeLimits = {
    depth: number;
    coping: number;
    stepsFrom?: Side;
    laneCount?: number;
    ladders?: readonly { side: Side; along: number }[];
};

/** Metres from its wall that entry steps reach down to `depth`, as `addPool` lays them. */
export const stepsReach = (depth: number): number => Math.max(2, Math.round(depth / 0.3)) * 0.36;

/** Half the width of the entry steps down from a wall `span` long, as `addPool` lays them. */
export const stepsHalfWidth = (span: number): number => Math.min(1.3, span / 2 - 0.3);

/** How long the wall of `rect` at `side` is. */
const wallLength = (rect: Rect, side: Side): number => {
    const [width, length] = rectSize(rect);
    return side === 'n' || side === 's' ? width : length;
};

const drawShallow = (random: SeededRandom, rect: Rect, limits: ShapeLimits, corner: number, sides: readonly Side[]) => {
    if (limits.laneCount || limits.depth < 1.2 || !random.chance(0.6)) return undefined;

    const side = limits.stepsFrom ?? random.pick(sides);
    if (!sides.includes(side)) return undefined;

    const [width, length] = rectSize(rect);
    const span = side === 'n' || side === 's' ? length : width;
    const depth = clamp(limits.depth * 0.45, 0.6, 0.95);
    const reach = Math.max(stepsReach(depth) + 0.8, corner + 0.2, span * random.range(0.25, 0.4));
    const slope = reach + Math.max(1.4, (limits.depth - depth) / 0.4);
    return slope <= span - corner - 0.3 ? { side, depth, reach, slope } : undefined;
};

const drawNotch = (
    random: SeededRandom,
    rect: Rect,
    limits: ShapeLimits,
    shallow: PoolShape['shallow'],
): Rect | undefined => {
    const [width, length] = rectSize(rect);
    if (limits.laneCount || limits.ladders?.length || width < 4.5 || length < 4.5 || !random.chance(0.45))
        return undefined;

    const allowed = cornerSides
        .map((touches, index) => ({ touches, index }))
        .filter(({ touches }) => !limits.stepsFrom || !touches.includes(limits.stepsFrom))
        .filter(({ touches }) => !shallow || touches.includes(oppositeSide[shallow.side]));
    if (!allowed.length) return undefined;

    const { index } = random.pick(allowed);
    let [cutX, cutZ] = [width * random.range(0.32, 0.5), length * random.range(0.32, 0.5)];
    if (shallow) {
        const free = (shallow.side === 'n' || shallow.side === 's' ? length : width) - shallow.slope - 0.3;
        if (shallow.side === 'n' || shallow.side === 's') cutZ = Math.min(cutZ, free);
        else cutX = Math.min(cutX, free);
    }
    if (cutX < 1.4 || cutZ < 1.4) return undefined;

    const [x, z] = rectCorners(rect)[index];
    const [x0, x1] = x === rect.x0 ? [x, x + cutX] : [x - cutX, x];
    const [z0, z1] = z === rect.z0 ? [z, z + cutZ] : [z - cutZ, z];
    return { x0, z0, x1, z1 };
};

/** A box drawn for a pool: sharp, softly rounded or round at its corners, now and then an L. */
const drawBox = (random: SeededRandom, rect: Rect, limits: ShapeLimits): PoolShape => {
    const [width, length] = rectSize(rect);
    const ladders = !!limits.ladders?.length;
    const style = random.weighted({ square: 3, soft: 4, round: limits.laneCount || ladders ? 0 : 2 });
    let corner =
        style === 'square'
            ? 0
            : style === 'soft'
              ? random.range(0.4, 1)
              : Math.min(width, length) * random.range(0.3, 0.45);
    if (limits.stepsFrom) corner = Math.min(corner, Math.max(0, wallLength(rect, limits.stepsFrom) / 2 - 1.45));
    if (ladders) corner = Math.min(corner, 0.5);
    const shallow = drawShallow(random, rect, limits, corner, ['n', 's', 'w', 'e']);
    const notch = drawNotch(random, rect, limits, shallow);
    return { plan: { kind: 'box', corner, ...(notch ? { notch } : {}) }, ...(shallow ? { shallow } : {}) };
};

/** Whether the steps and ladders a pool is built with stand in its water, against its wall. */
const holdsSteps = (rect: Rect, shape: PoolShape, limits: ShapeLimits): boolean => {
    const { water } = poolOutlines(rect, shape.plan, limits.coping);
    const wet = (side: Side, along: number, inward: number) =>
        pointInPolygon(poolPoint(rect, side, along, inward), water);
    const stepsFrom = shape.shallow?.side ?? limits.stepsFrom;
    if (stepsFrom) {
        const [start, end] = stepsFrom === 'n' || stepsFrom === 's' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const [middle, half] = [(start + end) / 2, stepsHalfWidth(end - start)];
        const reach = stepsReach(shape.shallow?.depth ?? limits.depth);
        for (const along of [middle - half, middle, middle + half])
            for (const inward of [0.05, reach / 2, reach]) if (!wet(stepsFrom, along, inward)) return false;
    }
    return (limits.ladders ?? []).every(({ side, along }) =>
        [-0.3, 0.3].every((offset) => wet(side, along + offset, 0.1)),
    );
};

/** Odds of each kind of free outline, by the length of the rect it is drawn in. */
const freeOdds = (length: number): Record<keyof typeof freeFamilies, number> => ({
    roundEnds: 2,
    bays: length >= 6 ? 2.5 : 1.5,
    waisted: length >= 8 ? 4 : 2,
    kidney: 1.5,
});

/**
 * A free outline drawn for a pool over `rect`, its steps and ladders against straight walls, a shallow end
 * at one end where it is deep enough, and over the waist of a long hourglass, a bridge.
 */
const drawFree = (random: SeededRandom, rect: Rect, limits: ShapeLimits): PoolShape | undefined => {
    const frame = poolFrame(rect);
    const kind = random.weighted(freeOdds(frame.length));
    const shallow = drawShallow(random, rect, limits, 0.3, frame.ends);
    const keeps = (side: Side) =>
        side === shallow?.side || side === limits.stepsFrom || !!limits.ladders?.some((ladder) => ladder.side === side);
    const kept = {
        ends: [keeps(frame.ends[0]), keeps(frame.ends[1])],
        banks: [keeps(frame.banks[0]), keeps(frame.banks[1])],
    } as const;
    const stepsHalf = stepsHalfWidth(frame.width);
    const outline = drawFreeOutline(random, frame, kind, kept, stepsHalf);
    if (!outline) return undefined;

    const shape: PoolShape = { plan: { kind: 'free', water: outline.water }, ...(shallow ? { shallow } : {}) };
    if (frame.length < 7 || frame.width < 3.4 || !random.chance(0.8)) return shape;

    const width = random.range(1.2, 1.7);
    const ends = bridgeAcross(outline, frame, { width, coping: limits.coping });
    if (!ends) return shape;

    const [from, to] = ends.map(([u, v]) => frame.point(u, v));
    return { ...shape, bridge: { from, to, width } };
};

/**
 * A shape drawn for a pool over `rect`. Half the time it is a box: sharp, softly rounded or round at its
 * corners, now and then an L, and in a pool deep enough, a shallow end sloping to the deep. Otherwise it
 * is drawn freehand: ends rounded off, round bays out of its sides, an hourglass with a bridge over its
 * waist, a kidney. It keeps the walls its steps and ladders stand against straight, and leaves lap pools
 * as boxes.
 */
export const drawPoolShape = (random: SeededRandom, rect: Rect, limits: ShapeLimits): PoolShape => {
    if (!limits.laneCount && random.chance(0.55)) {
        for (let attempt = 0; attempt < 4; attempt++) {
            const shape = drawFree(random, rect, limits);
            if (shape && holdsSteps(rect, shape, limits)) return shape;
        }
    }
    return drawBox(random, rect, limits);
};
