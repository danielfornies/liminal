import { clamp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectSize } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { signedArea } from '../MeshBatcher';

/**
 * How a pool departs from a plain tiled box, always inside the rect it is given: corners that round off,
 * a corner left out as deck so the water turns an L, and a shallow end that slopes away to the deep.
 */
export type PoolShape = {
    /** How far its outer corners round off, in metres. */
    corner: number;
    /** The corner of the rect left out as deck: a rect sharing one corner with it. */
    notch?: Rect;
    /**
     * Shallow along the wall at `side`, `depth` deep out to `reach` metres from that wall, then sloping
     * down to the pool's full depth by `slope` metres.
     */
    shallow?: { side: Side; depth: number; reach: number; slope: number };
};

/** Whether a shape is anything but a plain box. */
export const isShaped = (shape: PoolShape): boolean => shape.corner > 0 || !!shape.notch || !!shape.shallow;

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

/** One corner of a rounded outline: the sharp point it rounds off, and the arc that takes its place. */
type RoundedCorner = { sharp: Vec2; arc: Vec2[]; convex: boolean };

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
export const roundedOutline = (
    corners: readonly Vec2[],
    [convex, concave]: Vec2,
    offset: number,
): { points: Vec2[]; corners: RoundedCorner[] } => {
    const turning = signedArea(corners) > 0 ? 1 : -1;
    const count = corners.length;
    const edge = (from: Vec2, to: Vec2) => Math.hypot(to[0] - from[0], to[1] - from[1]);
    const rounded = corners.map((point, index): RoundedCorner => {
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
        const sharp: Vec2 = [point[0] + offset * (a[0] + b[0]), point[1] + offset * (a[1] + b[1])];
        // A concave corner pushed out further than it rounds comes to a point.
        if (!isConvex && radius <= offset)
            return { sharp, arc: Array.from({ length: arcSegments + 1 }, (): Vec2 => sharp), convex: false };

        const reach = isConvex ? radius + offset : radius - offset;
        const flip = ([x, z]: Vec2): Vec2 => [-x, -z];
        const [start, end] = isConvex ? [a, b] : [flip(a), flip(b)];
        const [from, to] = [Math.atan2(start[1], start[0]), Math.atan2(end[1], end[0])];
        const sweep = Math.atan2(Math.sin(to - from), Math.cos(to - from));
        const arc = Array.from({ length: arcSegments + 1 }, (_, step): Vec2 => {
            const angle = from + (sweep * step) / arcSegments;
            return [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
        });
        return { sharp, arc, convex: isConvex };
    });
    return { points: rounded.flatMap(({ arc }) => arc), corners: rounded };
};

/** How far a point lies from the wall of `rect` at `side`, into the rect. */
export const distanceFromWall = (rect: Rect, side: Side, [x, z]: Vec2): number =>
    side === 'n' ? z - rect.z0 : side === 's' ? rect.z1 - z : side === 'w' ? x - rect.x0 : rect.x1 - x;

/** The part of `outline` from `near` to `far` metres off the wall at `side`, by clipping it to that band. */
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

/** The deck a notch leaves inside the pool's hole, which is the rect `coping` wider all round. */
export const deckOf = (rect: Rect, notch: Rect, coping: number): Rect => ({
    x0: notch.x0 === rect.x0 ? rect.x0 - coping : notch.x0 + coping,
    z0: notch.z0 === rect.z0 ? rect.z0 - coping : notch.z0 + coping,
    x1: notch.x1 === rect.x1 ? rect.x1 + coping : notch.x1 - coping,
    z1: notch.z1 === rect.z1 ? rect.z1 + coping : notch.z1 - coping,
});

/** What a drawn shape must leave as it is: the entry steps' wall, lane lines and ladders. */
export type ShapeLimits = { depth: number; stepsFrom?: Side; laneCount?: number; ladders?: boolean };

/** Metres from its wall that entry steps reach down to `depth`, as `addPool` lays them. */
export const stepsReach = (depth: number): number => Math.max(2, Math.round(depth / 0.3)) * 0.36;

const drawShallow = (random: SeededRandom, rect: Rect, limits: ShapeLimits, corner: number) => {
    const [width, length] = rectSize(rect);
    if (limits.laneCount || limits.depth < 1.2 || !random.chance(0.6)) return undefined;

    const side =
        limits.stepsFrom ?? (width >= length ? random.pick(['w', 'e'] as const) : random.pick(['n', 's'] as const));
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
    if (limits.laneCount || limits.ladders || width < 4.5 || length < 4.5 || !random.chance(0.45)) return undefined;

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

/**
 * A shape drawn for a pool over `rect`: sharp, softly rounded or round at its corners; now and then an L,
 * and in a pool deep enough, a shallow end sloping to the deep. It keeps clear of the wall its steps
 * descend from, and leaves lap pools and pools with ladders straight-sided.
 */
export const drawPoolShape = (random: SeededRandom, rect: Rect, limits: ShapeLimits): PoolShape => {
    const [width, length] = rectSize(rect);
    const style = random.weighted({ square: 3, soft: 4, round: limits.laneCount || limits.ladders ? 0 : 2 });
    let corner =
        style === 'square'
            ? 0
            : style === 'soft'
              ? random.range(0.4, 1)
              : Math.min(width, length) * random.range(0.3, 0.45);
    if (limits.stepsFrom) {
        const span = limits.stepsFrom === 'n' || limits.stepsFrom === 's' ? width : length;
        corner = Math.min(corner, Math.max(0, span / 2 - 1.45));
    }
    if (limits.ladders) corner = Math.min(corner, 0.5);
    const shallow = drawShallow(random, rect, limits, corner);
    const notch = drawNotch(random, rect, limits, shallow);
    return { corner, ...(notch ? { notch } : {}), ...(shallow ? { shallow } : {}) };
};
