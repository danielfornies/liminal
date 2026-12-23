import { Vector3 } from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Vec3 } from '../../../types/geometry';
import type { SculptedMesh } from '../../sculpt/surfaceNets';
import { cross, lerp3, minus, plus, times, unit } from '../figures';

/**
 * The hard stones the statue of the dreamer is put together from: each a convex block of a few great planes, with a
 * narrow bevel along every edge that catches the light. As a block is no more than its planes, cutting it is one plane
 * more.
 */

/**
 * The part of the statue a stone belongs to, which says what slides with what. An arm is `arms` down to its elbow and
 * `forearm` from there, as a hand on a door or a wall must stay where it is.
 */
export type Part = 'head' | 'trunk' | 'skirts' | 'legs' | 'arms' | 'forearm';

/** Everything on the near side of a plane: the points whose reach along `facing` is at most `reach`. */
export type Plane = { facing: Vec3; reach: number };

export type Stone = { part: Part; planes: readonly Plane[] };

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Planes that lean apart by less than this, as the cosine between them, are cut as one. */
const alike = 0.955;
/** How wide the bevel along an edge is. */
const bevel = 0.0045;
/** A stone thinner than this is a splinter, and is left out. */
const thinnest = 0.007;

/** The stone round `points`, its small planes run together into great ones. */
export const stoneOf = (part: Part, points: readonly Vec3[]): Stone => {
    const hull = new ConvexGeometry(points.map((point) => new Vector3(...point)));
    const { array } = hull.attributes.position;
    const corner = (index: number): Vec3 => [array[index * 3], array[index * 3 + 1], array[index * 3 + 2]];
    const sides: { facing: Vec3; area: number }[] = [];
    for (let i = 0; i < array.length / 3; i += 3) {
        const across = cross(minus(corner(i + 1), corner(i)), minus(corner(i + 2), corner(i)));
        const area = Math.hypot(...across);
        if (area > 1e-8) sides.push({ facing: times(across, 1 / area), area });
    }
    hull.dispose();
    const facings: Vec3[] = [];
    for (const { facing } of sides.sort((a, b) => b.area - a.area))
        if (!facings.some((other) => dot(other, facing) > alike)) facings.push(facing);

    // Where planes run together the last ones may leave a corner far out, so a box holds it in.
    const axes: Vec3[] = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ];
    const planeAt = (facing: Vec3, spare: number): Plane => ({
        facing,
        reach: Math.max(...points.map((point) => dot(point, facing))) + spare,
    });
    return {
        part,
        planes: [
            ...facings.map((facing) => planeAt(facing, 0)),
            ...axes.flatMap((axis) => [planeAt(axis, 0.004), planeAt(times(axis, -1), 0.004)]),
        ],
    };
};

/** The corners of a stone, and each of its sides as the corners round it, turning left as seen from outside. */
const sidesOf = ({ planes }: Stone): { corners: Vec3[]; sides: { facing: Vec3; round: number[] }[] } => {
    const corners: Vec3[] = [];
    for (let i = 0; i < planes.length; i++)
        for (let j = i + 1; j < planes.length; j++) {
            const along = cross(planes[i].facing, planes[j].facing);
            if (dot(along, along) < 1e-6) continue;

            for (let k = j + 1; k < planes.length; k++) {
                const lean = dot(along, planes[k].facing);
                if (Math.abs(lean) < 1e-5) continue;

                const point = times(
                    plus(
                        plus(
                            times(cross(planes[j].facing, planes[k].facing), planes[i].reach),
                            times(cross(planes[k].facing, planes[i].facing), planes[j].reach),
                        ),
                        times(along, planes[k].reach),
                    ),
                    1 / lean,
                );
                const isOnStone = planes.every(({ facing, reach }) => dot(point, facing) <= reach + 1e-6);
                if (isOnStone && !corners.some((other) => Math.hypot(...minus(other, point)) < 3e-5))
                    corners.push(point);
            }
        }
    const sides = planes.flatMap(({ facing, reach }) => {
        const round = corners.flatMap((point, index) => (Math.abs(dot(point, facing) - reach) < 4e-5 ? [index] : []));
        if (round.length < 3) return [];

        const middle = middleOf(round.map((index) => corners[index]));
        const right = unit(minus(corners[round[0]], middle));
        const up = cross(facing, right);
        const angleOf = (index: number): number => {
            const out = minus(corners[index], middle);
            return Math.atan2(dot(out, up), dot(out, right));
        };
        return [{ facing, round: round.sort((a, b) => angleOf(a) - angleOf(b)) }];
    });
    return { corners, sides };
};

const middleOf = (points: readonly Vec3[]): Vec3 =>
    times(
        points.reduce((sum, point) => plus(sum, point), [0, 0, 0]),
        1 / points.length,
    );

/** What is left of a stone on the near side of a plane, or nothing worth keeping. */
const within = (stone: Stone, plane: Plane): Stone | undefined => {
    const left = { ...stone, planes: [...stone.planes, plane] };
    const { corners } = sidesOf(left);
    const depths = corners.map((corner) => dot(corner, plane.facing));
    return corners.length > 3 && Math.max(...depths) - Math.min(...depths) > thinnest ? left : undefined;
};

export const movedStone = (stone: Stone, by: Vec3): Stone => ({
    ...stone,
    planes: stone.planes.map(({ facing, reach }) => ({ facing, reach: reach + dot(facing, by) })),
});

/** A cut through the statue: all of `parts` past `from`, and short of `to` if given, slides `by`, or is `gone`. */
export type Slip = { parts: readonly Part[]; from: Plane; to?: Plane; by: Vec3 | 'gone' };

/** The stones once cut and slid. A stone the cut only grazes stays in one piece. */
export const slipped = (stones: readonly Stone[], { parts, from, to, by }: Slip): Stone[] => {
    const past = { facing: times(from.facing, -1), reach: -from.reach };
    return stones.flatMap((stone) => {
        if (!parts.includes(stone.part)) return [stone];

        const beyond = within(stone, past);
        if (!beyond) return [stone];

        const slid = to ? within(beyond, to) : beyond;
        if (!slid) return [stone];

        const rest = [within(stone, from), to && within(beyond, { facing: times(to.facing, -1), reach: -to.reach })];
        return [...(by === 'gone' ? [] : [movedStone(slid, by)]), ...rest.filter((piece) => piece !== undefined)];
    });
};

/** How far from `from` along `way` a line comes out of a stone, or nothing where it misses it. */
export const reachThrough = ({ planes }: Stone, from: Vec3, way: Vec3): number | undefined => {
    let [enters, leaves] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (const { facing, reach } of planes) {
        const lean = dot(way, facing);
        const left = reach - dot(from, facing);
        if (Math.abs(lean) < 1e-6) {
            if (left < 0) return undefined;
        } else if (lean > 0) leaves = Math.min(leaves, left / lean);
        else enters = Math.max(enters, left / lean);
    }
    return enters < leaves ? leaves : undefined;
};

/** The triangles of `stones`, their edges bevelled and every plane of them flat. */
export const meshStones = (stones: readonly Stone[]): SculptedMesh => {
    const positions: number[] = [];
    const normals: number[] = [];
    /** Fills in the polygon `round`, turned to face `out`. */
    const fill = (round: readonly Vec3[], out: Vec3): void => {
        for (let i = 1; i + 1 < round.length; i++) {
            const across = cross(minus(round[i], round[0]), minus(round[i + 1], round[0]));
            if (Math.hypot(...across) < 1e-10) continue;

            const isOutward = dot(across, out) > 0;
            const facing = times(unit(across), isOutward ? 1 : -1);
            for (const point of isOutward ? [round[0], round[i], round[i + 1]] : [round[0], round[i + 1], round[i]]) {
                positions.push(...point);
                normals.push(...facing);
            }
        }
    };
    for (const stone of stones) bevelled(stone, fill);
    return { positions: new Float32Array(positions), normals: new Float32Array(normals) };
};

/** Hands `fill` every side of a stone drawn in by its bevel, and the bevels along its edges and at its corners. */
const bevelled = (stone: Stone, fill: (round: readonly Vec3[], out: Vec3) => void): void => {
    const { corners, sides } = sidesOf(stone);
    const drawnIn = sides.map(({ facing, round }) => {
        const middle = middleOf(round.map((index) => corners[index]));
        const inset = new Map<number, Vec3>();
        round.forEach((index, i) => {
            const at = corners[index];
            const on = unit(minus(corners[round[(i + 1) % round.length]], at));
            const back = unit(minus(corners[round[(i + round.length - 1) % round.length]], at));
            const go = times(plus(on, back), bevel / Math.max(0.35, Math.hypot(...cross(on, back))));
            const isTooFar = Math.hypot(...go) > Math.hypot(...minus(middle, at)) * 0.6;
            inset.set(index, isTooFar ? lerp3(at, middle, 0.6) : plus(at, go));
        });
        return { facing, round, inset };
    });
    for (const { facing, inset } of drawnIn) fill([...inset.values()], facing);

    for (const [i, side] of drawnIn.entries())
        for (const other of drawnIn.slice(i + 1)) {
            const [a, b] = side.round.filter((index) => other.inset.has(index));
            const edge = [side.inset.get(a), side.inset.get(b), other.inset.get(b), other.inset.get(a)];
            fill(
                edge.filter((point) => point !== undefined),
                plus(side.facing, other.facing),
            );
        }
    corners.forEach((corner, index) => {
        const meeting = drawnIn.filter(({ inset }) => inset.has(index));
        const out = unit(meeting.reduce<Vec3>((sum, { facing }) => plus(sum, facing), [0, 1e-9, 0]));
        const right = unit(cross(out, Math.abs(out[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
        const up = cross(out, right);
        const round = meeting
            .map(({ inset }) => inset.get(index) ?? corner)
            .map((point) => {
                const away = minus(point, corner);
                return { point, angle: Math.atan2(dot(away, up), dot(away, right)) };
            })
            .sort((a, b) => a.angle - b.angle);
        fill(
            round.map(({ point }) => point),
            out,
        );
    });
};
