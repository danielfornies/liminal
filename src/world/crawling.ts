import { beasts } from '../design/huntingBeasts';
import { distanceBetween } from '../shared/geometry';
import { clamp, lerp } from '../shared/math';
import type { Beast } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { WorldPhysics } from './WorldPhysics';

/**
 * How a beast that crawls (`BeastKind.crawls`) goes through a tunnel its own length and hardly wider than itself: it
 * sees the low roof coming, squares up before the mouth, folds round the corner and draws its hindquarters after it.
 */

type Ground = Pick<WorldPhysics, 'floorAt' | 'isAnyBlocked' | 'resolveCircle'>;

/** Room to rear up, too `low` for that, or `tooLow` even to go on all fours. */
export type Roof = 'high' | 'low' | 'tooLow';

/** A beast as it lies: its middle, which way it faces, and where its hindquarters end. */
export type Crawler = { kind: Beast; feet: Vec3; turn: number; trailing?: Vec2 };

/** Metres between the points a way is looked along. */
const stride = 0.4;
/** Metres its body reaches behind its middle and ahead of it, its head among it. */
const reaches = { behind: 1.2, ahead: 1.2 };
/**
 * Its head keeps to its way `head` metres before its middle. Its hindquarters are `hind` metres long from its waist,
 * `waist` metres behind its middle, and fold as far round a corner as `most` radians.
 */
const body = { head: 1, waist: 0.25, hind: 0.8, most: 1.15 };
/** How far out from just inside a mouth it squares up, in metres: the first of these there is floor for. */
const squaresAt = [1.2, 0.95, 0.7];
/** How far aside of a tunnel's middle it may stand and still be right before its mouth, in metres. */
const squareWithin = 0.3;
/** How far along its way it looks for a mouth. */
const looksAhead = 3.2;

const apart = (a: Vec3, b: Vec3): number => distanceBetween([a[0], a[2]], [b[0], b[2]]);

const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Points a stride apart along `way` over the ground from its first place, as far as `furthest` metres. */
const pointsAlong = (way: readonly Vec3[], furthest: number): Vec2[] => {
    const points: Vec2[] = [];
    let walked = 0;
    for (let index = 1; index < way.length && walked < furthest; index++) {
        const [from, to] = [way[index - 1], way[index]];
        const length = apart(from, to);
        for (let next = (points.length + 1) * stride; next <= Math.min(walked + length, furthest); next += stride) {
            const share = (next - walked) / length;
            points.push([lerp(from[0], to[0], share), lerp(from[2], to[2], share)]);
        }
        walked += length;
    }
    return points;
};

/** Over which of `points`, each a stride on from the last, something hangs lower than `height` that it can pass under. */
const lowOver = (ground: Ground, points: readonly Vec2[], feet: number, kind: Beast, height: number): boolean[] => {
    const floors: number[] = [];
    for (const point of points) floors.push(ground.floorAt(point, floors.at(-1) ?? feet).height);
    const lowest = Math.min(...floors);
    // Mostly nothing is there at all, which takes one look.
    if (!ground.isAnyBlocked(points, lowest, Math.max(...floors) - lowest + height)) return points.map(() => false);

    return points.map(
        (point, index) =>
            ground.isAnyBlocked([point], floors[index], height) &&
            !ground.isAnyBlocked([point], floors[index], beasts[kind].body.height),
    );
};

/** What hangs over it, all along its body and over `way`, the way before it from where it is. */
export const roofOver = (ground: Ground, { kind, feet, turn, trailing }: Crawler, way: readonly Vec3[]): Roof => {
    const { crawls, rears } = beasts[kind];
    if (!crawls) return 'high';

    const middle: Vec2 = [feet[0], feet[2]];
    const facing: Vec2 = [Math.sin(turn), Math.cos(turn)];
    const behind = trailing ? distanceBetween(middle, trailing) : 0;
    // Folded round a corner, its hindquarters lie off to the side.
    const back: Vec2 =
        trailing && behind ? [(middle[0] - trailing[0]) / behind, (middle[1] - trailing[1]) / behind] : facing;
    const along: Vec2[] = [];
    for (let distance = -reaches.behind; distance <= reaches.ahead; distance += stride) {
        const [ux, uz] = distance < 0 ? back : facing;
        along.push([middle[0] + ux * distance, middle[1] + uz * distance]);
    }
    const ahead = pointsAlong(way, crawls.ahead);
    const isUnder = (height: number) =>
        [along, ahead].some((points) => lowOver(ground, points, feet[1], kind, height).includes(true));
    if (isUnder(crawls.under)) return 'tooLow';

    return rears && isUnder(rears.height) ? 'low' : 'high';
};

/** Which way it faces: to where `way` lies a head's reach before it, off the walls. */
export const facingAlong = (ground: Ground, { kind, feet: [x, y, z] }: Crawler, way: readonly Vec3[]): number => {
    const { body: trunk, crawls } = beasts[kind];
    const points = pointsAlong(way, body.head * 2);
    const end = way[way.length - 1];
    const aim = points.find(([px, pz]) => Math.hypot(px - x, pz - z) >= body.head) ?? ([end[0], end[2]] satisfies Vec2);
    const [toX, toZ] = ground.resolveCircle(aim, crawls?.aside ?? trunk.radius, y, trunk.height);
    return Math.atan2(toX - x, toZ - z);
};

/** Its hindquarters drawn after it: where they end, and how far they lie from the way it faces, in radians. */
export const drawnAlong = (
    ground: Ground,
    { kind, feet: [x, y, z], turn, trailing }: Crawler,
): { trailing: Vec2; bend: number } => {
    const waist: Vec2 = [x - Math.sin(turn) * body.waist, z - Math.cos(turn) * body.waist];
    const before: Vec2 = trailing ?? [waist[0] - Math.sin(turn), waist[1] - Math.cos(turn)];
    const { radius, height } = beasts[kind].body;
    const [hindX, hindZ] = ground.resolveCircle(before, radius, y, height);
    const bend = clamp(turnTo(turn, Math.atan2(waist[0] - hindX, waist[1] - hindZ)), -body.most, body.most);
    const lies = turn + bend;
    return { trailing: [waist[0] - Math.sin(lies) * body.hind, waist[1] - Math.cos(lies) * body.hind], bend };
};

/** Whether a body that wide could go straight from `from` to `to` over a floor at `height`. */
const isClear = (ground: Ground, from: Vec3, to: Vec3, kind: Beast): boolean => {
    const { radius, height } = beasts[kind].body;
    return !ground.isAnyBlocked(pointsAlong([from, to], apart(from, to)), from[1], height, radius - 0.02);
};

/**
 * The places of `way` after its first, where it is, led straight into or out of the next tunnel's mouth along its
 * middle, so that it does not cut the corner with its shoulders. The same places where no mouth is near.
 */
export const squaredUp = (ground: Ground, kind: Beast, way: readonly Vec3[]): readonly Vec3[] => {
    const [feet, ...places] = way;
    const { crawls, body: trunk } = beasts[kind];
    if (!crawls || !places.length) return places;

    const points: Vec2[] = [[feet[0], feet[2]], ...pointsAlong(way, looksAhead)];
    const low = lowOver(ground, points, feet[1], kind, crawls.under);
    const change = low.findIndex((isLow, index) => index > 0 && isLow !== low[index - 1]);
    if (change < 0) return places;

    const isEntry = low[change];
    const inside = isEntry ? change : change - 1;
    const deeper = isEntry ? inside + 1 : inside - 1;
    if (!low[deeper]) return places;

    const middleOf = (index: number) => ground.resolveCircle(points[index], crawls.aside, feet[1], trunk.height);
    const [mouth, depth] = [middleOf(inside), middleOf(deeper)];
    const length = distanceBetween(mouth, depth);
    if (length < stride / 2) return places;

    const out: Vec2 = [(mouth[0] - depth[0]) / length, (mouth[1] - depth[1]) / length];
    const placeAt = ([x, z]: Vec2): Vec3 => [x, ground.floorAt([x, z], feet[1]).height, z];
    const within = placeAt(mouth);
    const outside = squaresAt
        .map((distance) => placeAt([mouth[0] + out[0] * distance, mouth[1] + out[1] * distance]))
        .find((place) => isClear(ground, within, place, kind));
    // Already led so.
    if (!outside || places.some((place) => apart(place, outside) < 0.2)) return places;

    const [fromX, fromZ] = [feet[0] - mouth[0], feet[2] - mouth[1]];
    const isBeforeIt = Math.abs(fromX * out[1] - fromZ * out[0]) < squareWithin;
    // Right before the mouth, it does not back away from it.
    if (isEntry && isBeforeIt && fromX * out[0] + fromZ * out[1] < apart(within, outside)) return places;

    const farAlong = places.map((_, index) =>
        way.slice(1, index + 2).reduce((sum, place, step) => sum + apart(way[step], place), 0),
    );
    const at = inside * stride;
    const [from, to] = isEntry ? [at - 2, at] : [at, at + 1.5];
    const before = places.filter((_, index) => farAlong[index] < from);
    const after = places.filter((_, index) => farAlong[index] > to);
    const led = isEntry ? [outside, within] : [within, outside];
    const joins: [Vec3, Vec3][] = [
        [before.at(-1) ?? feet, led[0]],
        [led[1], after[0] ?? led[1]],
    ];
    return joins.every(([a, b]) => isClear(ground, a, b, kind)) ? [...before, ...led, ...after] : places;
};
