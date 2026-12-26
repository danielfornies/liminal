import { worldConfig } from '../design/worldConfig';
import { type MaterialKey, repeatMetersOf } from '../materials/materialCatalog';
import { clamp, lerp } from '../shared/math';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import type { Side } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf } from './edgeFrame';
import { edgeJambRadius, edgeOpeningLevel, edgeOpeningTop } from './walls';

/**
 * The inner perimeter of a room: its walls walked round from corner to corner. A profile swept along it,
 * such as a cove, a lean or a moulding, follows the rounded corners, meets itself in a mitre where it
 * reaches further in than a corner's radius, and stops with a clean end wherever something breaks it.
 */

const { chunkSize: size, wallHalfThickness: half } = worldConfig;

export const corners = ['ne', 'se', 'sw', 'nw'] as const;
export type Corner = (typeof corners)[number];

/**
 * The perimeter, walked with the room on the left-hand turn: along the north wall eastwards, round the
 * north-east corner, down the east wall, and so on. Each side runs from one corner to the next.
 */
const sideLayout: Record<Side, { from: Corner; to: Corner; increasing: boolean; inward: Vec2 }> = {
    n: { from: 'nw', to: 'ne', increasing: true, inward: [0, 1] },
    e: { from: 'ne', to: 'se', increasing: true, inward: [-1, 0] },
    s: { from: 'se', to: 'sw', increasing: false, inward: [0, -1] },
    w: { from: 'sw', to: 'nw', increasing: false, inward: [1, 0] },
};

/** Each corner: its sides, which end of each side it sits at, its inner point, and the room's diagonal. */
export const cornerLayout: Record<
    Corner,
    { sides: [Side, Side]; atStart: boolean[]; point: Vec2; diagonal: Vec2; angle: number }
> = {
    ne: {
        sides: ['n', 'e'],
        atStart: [false, true],
        point: [size - half, half],
        diagonal: [-1, 1],
        angle: 1.5 * Math.PI,
    },
    se: { sides: ['e', 's'], atStart: [false, false], point: [size - half, size - half], diagonal: [-1, -1], angle: 0 },
    sw: {
        sides: ['s', 'w'],
        atStart: [true, false],
        point: [half, size - half],
        diagonal: [1, -1],
        angle: 0.5 * Math.PI,
    },
    nw: { sides: ['w', 'n'], atStart: [true, true], point: [half, half], diagonal: [1, 1], angle: Math.PI },
};

/** How a corner is finished: rounded over a radius, a plain mitred corner, or none where a side is open. */
export type CornerShape = { kind: 'round'; radius: number } | { kind: 'sharp' } | { kind: 'none' };

/** How each corner of a room is finished. */
export type CornerPlan = Record<Corner, CornerShape>;

export const wallAt = ({ edges }: ChunkInfo, side: Side) => edges[side].shape.kind !== 'open';

/**
 * Where the wall at `side` runs straight, in metres along it from its lower coordinate: between the
 * rounded corners at its ends, or the faces of the walls it meets.
 */
export const straightSpan = (plan: CornerPlan, side: Side): Vec2 => {
    const { from, to, increasing } = sideLayout[side];
    const reach = (corner: Corner): number => {
        const shape = plan[corner];
        return shape.kind === 'round' ? half + shape.radius : shape.kind === 'sharp' ? half : 0;
    };
    const [low, high] = increasing ? [from, to] : [to, from];
    return [reach(low), size - reach(high)];
};

const arcCenter = (corner: Corner, radius: number): Vec2 => {
    const { point, diagonal } = cornerLayout[corner];
    return [point[0] + diagonal[0] * radius, point[1] + diagonal[1] * radius];
};

export const arcPoints = (context: ChunkContext, corner: Corner, radius: number): Vec2[] => {
    const center = arcCenter(corner, radius);
    const start = cornerLayout[corner].angle;
    const count = context.mesh.segments(Math.max(6, Math.round(radius * 7)), 4);
    return Array.from({ length: count + 1 }, (_, index) => {
        const angle = start + (Math.PI / 2) * (index / count);
        return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
    });
};

/**
 * A point on the perimeter with the direction a profile grows out from it (longer at a mitred corner)
 * and the wall's normal there, and how far round the room it lies, for textures.
 */
type Station = { point: Vec2; offset: Vec2; normal: Vec2; distance: number };

/** A point of a profile's cross-section: how far out from the wall, how high, its normal, and its length so far. */
export type ProfilePoint = { out: number; height: number; normal: Vec2; length: number };

/**
 * A profile's cross-section, and the point on the wall its ends are closed to, such as the corner of wall
 * and ceiling (or floor) a cove hides. One with `covers` is no moulding but a stain laid on the wall: each says how much of
 * the wall its point hides (`MeshBatcher.laidQuad`), and it thins out to nothing at its ends.
 */
export type Profile = { points: ProfilePoint[]; corner: { out: number; height: number }; covers?: readonly number[] };

/** Over how many metres a stain thins out at its ends. */
export const stainFades = 0.12;

/**
 * A profile through `outline`, `[out, height]` points from the wall round to the wall, with a crisp edge
 * at every point, as a moulding is cut: each stretch faces its own way. Its ends close on the wall at
 * `corner`, or at its middle height when left out.
 */
export const crispProfile = (outline: readonly Vec2[], corner?: Vec2): Profile => {
    const points: ProfilePoint[] = [];
    let length = 0;
    for (let index = 0; index + 1 < outline.length; index++) {
        const [a, b] = [outline[index], outline[index + 1]];
        const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (run < 1e-5) continue;

        // Facing out of the wall, with the outline running from the foot up and back: the stretch's right hand.
        const normal: Vec2 = [(b[1] - a[1]) / run, -(b[0] - a[0]) / run];
        points.push({ out: a[0], height: a[1], normal, length });
        length += run;
        points.push({ out: b[0], height: b[1], normal, length });
    }
    const heights = outline.map(([, height]) => height);
    const [out, height] = corner ?? [0, (Math.min(...heights) + Math.max(...heights)) / 2];
    return { points, corner: { out, height } };
};

const sidePoint = (side: Side, along: number): Vec2 => {
    switch (side) {
        case 'n':
            return [along, half];
        case 's':
            return [along, size - half];
        case 'w':
            return [half, along];
        case 'e':
            return [size - half, along];
    }
};

/** Where a side starts or ends at `corner`, in metres along the edge. */
const sideEnd = (shape: CornerShape, nearStart: boolean): number => {
    const inset = shape.kind === 'round' ? half + shape.radius : shape.kind === 'sharp' ? half : 0;
    return nearStart ? inset : size - inset;
};

/**
 * The perimeter as stations, and for each stretch between one station and the next whether the profile
 * runs there: not across `blocked` ranges along a side, nor past a corner where a side is open.
 */
const perimeter = (
    context: ChunkContext,
    shapes: CornerPlan,
    blocked: Record<Side, Vec2[]>,
): { stations: Station[]; covered: boolean[] } => {
    const stations: Station[] = [];
    const covered: boolean[] = [];
    let distance = 0;
    let joinCovered = shapes.nw.kind !== 'none';
    const add = (station: Omit<Station, 'distance'>, isCovered: boolean) => {
        if (stations.length) {
            const last = stations[stations.length - 1].point;
            distance += Math.hypot(station.point[0] - last[0], station.point[1] - last[1]);
            covered.push(isCovered);
        }
        stations.push({ ...station, distance });
    };
    for (const side of ['n', 'e', 's', 'w'] as const) {
        const { from, to, increasing, inward } = sideLayout[side];
        if (wallAt(context.info, side)) {
            const start = sideEnd(shapes[from], increasing);
            const end = sideEnd(shapes[to], !increasing);
            const cuts = blocked[side].flat().filter((cut) => (cut - start) * (end - cut) > 0);
            const alongs = [start, ...cuts.sort((a, b) => (increasing ? a - b : b - a)), end];
            alongs.forEach((along, index) => {
                const atCorner = index === 0 ? shapes[from] : index === alongs.length - 1 ? shapes[to] : undefined;
                const corner = index === 0 ? from : to;
                const offset = atCorner?.kind === 'sharp' ? cornerLayout[corner].diagonal : inward;
                const middle = index === 0 ? along : (along + alongs[index - 1]) / 2;
                const open = blocked[side].some(([low, high]) => middle > low && middle < high);
                add({ point: sidePoint(side, along), offset, normal: inward }, index === 0 ? joinCovered : !open);
            });
        }
        const corner = to;
        const shape = shapes[corner];
        joinCovered = shape.kind !== 'none' && wallAt(context.info, side);
        if (shape.kind === 'round') {
            const center = arcCenter(corner, shape.radius);
            for (const point of arcPoints(context, corner, shape.radius)) {
                const normal: Vec2 = [(center[0] - point[0]) / shape.radius, (center[1] - point[1]) / shape.radius];
                add({ point, offset: normal, normal }, joinCovered);
            }
        }
    }
    if (stations.length)
        covered.push(shapes.nw.kind !== 'none' && wallAt(context.info, 'n') && wallAt(context.info, 'w'));
    return { stations, covered };
};

/** Maximal stretches of the perimeter the profile runs along; `closed` when it goes all the way round. */
const runsOf = ({ stations, covered }: { stations: Station[]; covered: boolean[] }) => {
    const count = stations.length;
    if (count < 2) return [];
    if (covered.every(Boolean))
        return [
            {
                stations: [
                    ...stations,
                    {
                        ...stations[0],
                        distance:
                            stations[count - 1].distance +
                            Math.hypot(
                                stations[0].point[0] - stations[count - 1].point[0],
                                stations[0].point[1] - stations[count - 1].point[1],
                            ),
                    },
                ],
                closed: true,
            },
        ];

    const first = (covered.findIndex((isCovered) => !isCovered) + 1) % count;
    const runs: { stations: Station[]; closed: boolean }[] = [];
    let current: Station[] = [];
    for (let step = 0; step < count; step++) {
        const index = (first + step) % count;
        if (!current.length) current.push(stations[index]);
        if (covered[index]) {
            current.push(stations[(index + 1) % count]);
        } else {
            if (current.length > 1) runs.push({ stations: current, closed: false });
            current = [];
        }
    }
    if (current.length > 1) runs.push({ stations: current, closed: false });
    return runs;
};

/**
 * Where a profile `out` metres from the wall at `station` lies at `height`. It never passes the line `out`
 * metres in from any other wall, so where it reaches further in than a rounded corner's radius it meets
 * the profile from the next wall in a mitre, as a vault's two halves meet along the diagonal.
 */
const positionOf = (context: ChunkContext, station: Station, out: number, height: number): Vec3 => {
    const x = station.point[0] + station.offset[0] * out;
    const z = station.point[1] + station.offset[1] * out;
    const walled = (side: Side) => wallAt(context.info, side);
    const near = half + out;
    const keep = (value: number, low: Side, high: Side) =>
        Math.min(walled(high) ? size - near : value, Math.max(walled(low) ? near : value, value));
    return [keep(x, 'w', 'e'), height, keep(z, 'n', 's')];
};

const normalOf = (station: Station, point: ProfilePoint): Vec3 => {
    const normal: Vec3 = [station.normal[0] * point.normal[0], point.normal[1], station.normal[1] * point.normal[0]];
    const length = Math.hypot(...normal) || 1;
    return [normal[0] / length, normal[1] / length, normal[2] / length];
};

/** The run with a station more a little way in from either end, and how much of a stain is left at each. */
const thinnedOut = ({ stations, closed }: { stations: Station[]; closed: boolean }): (Station & { left: number })[] => {
    if (closed) return stations.map((station) => ({ ...station, left: 1 }));

    const [from, to] = [stations[0].distance, stations[stations.length - 1].distance];
    const fades = Math.min(stainFades, (to - from) / 2);
    const leftAt = (distance: number) => clamp(Math.min(distance - from, to - distance) / fades, 0, 1);
    return stations.flatMap((station, index) => {
        const next = stations[index + 1];
        const here = { ...station, left: leftAt(station.distance) };
        if (!next) return [here];

        const between = [from + fades, to - fades]
            .filter((distance) => distance > station.distance + 1e-3 && distance < next.distance - 1e-3)
            .map((distance) => {
                const share = (distance - station.distance) / (next.distance - station.distance);
                const point: Vec2 = [
                    lerp(station.point[0], next.point[0], share),
                    lerp(station.point[1], next.point[1], share),
                ];
                return { ...(share < 0.5 ? station : next), point, distance, left: leftAt(distance) };
            });
        return [here, ...between];
    });
};

/** A stain laid on the wall along a run of stations. */
const stain = (
    context: ChunkContext,
    material: MaterialKey,
    run: { stations: Station[]; closed: boolean },
    { points }: Profile,
    covers: readonly number[],
): void => {
    const [repeatU, repeatV] = repeatMetersOf(material);
    const stations = thinnedOut(run);
    for (let i = 0; i < stations.length - 1; i++) {
        const [a, b] = [stations[i], stations[i + 1]];
        if (b.distance - a.distance < 1e-4) continue;

        for (let j = 0; j < points.length - 1; j++) {
            const corners = [
                [a, j],
                [b, j],
                [b, j + 1],
                [a, j + 1],
            ] as const;
            const place = ([station, at]: (typeof corners)[number]): Vec3 =>
                positionOf(context, station, points[at].out, points[at].height);
            const facing = ([station, at]: (typeof corners)[number]): Vec3 => normalOf(station, points[at]);
            const uv = ([station, at]: (typeof corners)[number]): Vec2 => [
                station.distance / repeatU,
                points[at].height / repeatV,
            ];
            const [p, q, r, s] = corners;
            context.mesh.laidQuad(
                material,
                [place(p), place(q), place(r), place(s)],
                [facing(p), facing(q), facing(r), facing(s)],
                corners.map(([station, at]) => covers[at] * station.left),
                [uv(p), uv(q), uv(r), uv(s)],
            );
        }
    }
};

/** The profile swept along a run of stations, and a flat end wherever the run stops short. */
const sweep = (
    context: ChunkContext,
    material: MaterialKey,
    run: { stations: Station[]; closed: boolean },
    profile: Profile,
) => {
    const [repeatU, repeatV] = repeatMetersOf(material);
    const { stations } = run;
    // A run that goes nowhere, as round a corner whose both sides are blocked, has no profile to cap. Its
    // caps would have no direction to face, and a surface without a normal shades as NaN.
    if (stations[stations.length - 1].distance - stations[0].distance < 1e-4) return;

    const position = (station: Station, out: number, height: number) => positionOf(context, station, out, height);
    const points = profile.points;
    for (let i = 0; i < stations.length - 1; i++) {
        const [a, b] = [stations[i], stations[i + 1]];
        if (b.distance - a.distance < 1e-4) continue;

        for (let j = 0; j < points.length - 1; j++) {
            const [p, q] = [points[j], points[j + 1]];
            if (q.length - p.length < 1e-5) continue;

            context.mesh.smoothQuad(
                material,
                [
                    position(a, p.out, p.height),
                    position(b, p.out, p.height),
                    position(b, q.out, q.height),
                    position(a, q.out, q.height),
                ],
                [normalOf(a, p), normalOf(b, p), normalOf(b, q), normalOf(a, q)],
                [
                    [a.distance / repeatU, p.length / repeatV],
                    [b.distance / repeatU, p.length / repeatV],
                    [b.distance / repeatU, q.length / repeatV],
                    [a.distance / repeatU, q.length / repeatV],
                ],
            );
        }
    }
    if (run.closed) return;

    const cap = (station: Station, toward: Station) => {
        const direction: Vec2 = [toward.point[0] - station.point[0], toward.point[1] - station.point[1]];
        const length = Math.hypot(...direction) || 1;
        const normal: Vec3 = [-direction[0] / length, 0, -direction[1] / length];
        const base = position(station, profile.corner.out, profile.corner.height);
        for (let j = 0; j < points.length - 1; j++) {
            const [p, q] = [points[j], points[j + 1]];
            if (q.length - p.length < 1e-5) continue;

            const end = position(station, q.out, q.height);
            context.mesh.quad(material, [base, position(station, p.out, p.height), end, end], normal);
        }
    };
    const distinct = (from: number, step: number) => {
        for (let index = from + step; index >= 0 && index < stations.length; index += step) {
            if (stations[index].distance - stations[from].distance !== 0) return stations[index];
        }
        return stations[from];
    };
    cap(stations[0], distinct(0, 1));
    cap(stations[stations.length - 1], distinct(stations.length - 1, -1));
};

/** Sweeps `profile` round the room, along every wall and round its corners, except across `blocked` ranges. */
export const sweepRound = (
    context: ChunkContext,
    shapes: CornerPlan,
    blocked: Record<Side, Vec2[]>,
    material: MaterialKey,
    profile: Profile,
): void => {
    for (const run of runsOf(perimeter(context, shapes, blocked)))
        if (profile.covers) stain(context, material, run, profile, profile.covers);
        else sweep(context, material, run, profile);
};

/** A band to run round a room's edge walls, and the ranges along each side it stops short of. */
export type WallBand = { material: MaterialKey; profile: Profile; blocked: Record<Side, Vec2[]> };

/** Ranges along `side` where `rects` come within `depth` of its wall face. */
export const rangesNear = (side: Side, rects: readonly Rect[], depth: number): Vec2[] =>
    rects.flatMap((rect): Vec2[] => {
        const near =
            side === 'n'
                ? rect.z0 < half + depth
                : side === 's'
                  ? rect.z1 > size - half - depth
                  : side === 'w'
                    ? rect.x0 < half + depth
                    : rect.x1 > size - half - depth;
        if (!near) return [];
        return side === 'n' || side === 's' ? [[rect.x0 - 0.05, rect.x1 + 0.05]] : [[rect.z0 - 0.05, rect.z1 + 0.05]];
    });

/** An opening's span widened by `pad`, and by its jambs' rounding, so a profile stops before the jamb turns. */
export const padded = (context: ChunkContext, side: Side, [start, end]: Vec2, pad: number): Vec2 => {
    const reach = pad + edgeJambRadius(context, side);
    return [start - reach, end + reach];
};

/** For each side, the ranges `blocking` gives along it. */
export const bySide = (blocking: (side: Side) => Vec2[]): Record<Side, Vec2[]> => ({
    n: blocking('n'),
    e: blocking('e'),
    s: blocking('s'),
    w: blocking('w'),
});

/**
 * The stretches of the wall at `side` that whatever runs along it `depth` metres deep between `heights`
 * must stop short of: its opening, if that reaches between those heights, widened by `pad`; whatever
 * hangs there; structure standing close, such as a column, a stair or a gallery; and a hole in the
 * ceiling or the floor it would run into.
 */
export const obstructedRanges = (
    context: ChunkContext,
    side: Side,
    depth: number,
    heights: Vec2,
    pad = 0.02,
): Vec2[] => {
    const [low, high] = heights;
    const span = openSpanOf(context.info.edges[side].shape);
    const opening =
        span && edgeOpeningTop(context, side) > low - 0.05 && edgeOpeningLevel(context, side) < high + 0.05
            ? [padded(context, side, span, pad)]
            : [];
    const mounts = context
        .mountsOn(side)
        .filter((mount) => mount.heights[0] < high && mount.heights[1] > low)
        .map((mount) => mount.along);
    const holes = [
        ...(high > context.ceilingHeight - 0.05 ? context.ceilingHoles : []),
        ...(low < 0.05 ? context.floorHoles : []),
    ];
    return [...opening, ...mounts, ...rangesNear(side, [...context.structureBetween(heights), ...holes], depth)];
};
