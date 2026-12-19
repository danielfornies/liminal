import { worldConfig } from '../design/worldConfig';
import { type MaterialKey, repeatMetersOf } from '../materials/materialCatalog';
import { rectOf } from '../shared/rect';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import type { Side } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf } from './edgeFrame';
import { edgeJambRadius, edgeOpeningTop, edgeWallHeight } from './walls';

/**
 * Takes the box out of a room: rounds the corners where two solid walls meet, and runs coves where walls
 * meet the ceiling and the floor, all as the zone's `form` asks. The coves sweep one profile round the
 * whole room, following the rounded corners, and stop with a clean end where an opening breaks them.
 */

const { chunkSize: size, wallHalfThickness: half } = worldConfig;

const corners = ['ne', 'se', 'sw', 'nw'] as const;
type Corner = (typeof corners)[number];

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
const cornerLayout: Record<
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
type CornerShape = { kind: 'round'; radius: number } | { kind: 'sharp' } | { kind: 'none' };

/** Gap kept between a rounded corner and an opening along either of its walls. */
const openingClearance = 0.4;

const wallAt = ({ edges }: ChunkInfo, side: Side) => edges[side].shape.kind !== 'open';

/** The square a rounded corner of `radius` takes from the room, with a little room to spare. */
const cornerSquare = (corner: Corner, radius: number): Rect => {
    const { point, diagonal } = cornerLayout[corner];
    const reach = radius + 0.15;
    const far: Vec2 = [point[0] + diagonal[0] * reach, point[1] + diagonal[1] * reach];
    return rectOf(point[0], point[1], far[0], far[1]);
};

/** Whether a rounded corner of `radius` keeps clear of the openings along both its walls. */
const clearOfOpenings = ({ edges }: ChunkInfo, corner: Corner, radius: number): boolean => {
    const { sides, atStart } = cornerLayout[corner];
    const reach = radius + openingClearance;
    return sides.every((side, index) => {
        const span = openSpanOf(edges[side].shape);
        if (!span) return true;
        return atStart[index] ? span[0] > reach : span[1] < size - reach;
    });
};

/**
 * The radii a corner may round over, largest first: the zone's, then smaller ones for when columns or
 * stairs stand close, never tighter than the ceiling cove that follows it round. Empty for a sharp
 * corner; `none` where a side is open and there is no corner at all.
 */
const radiusChoices = (info: ChunkInfo, corner: Corner): number[] | 'none' => {
    if (!cornerLayout[corner].sides.every((side) => wallAt(info, side))) return 'none';

    const { form, enclosure } = info.zone;
    const wanted = form?.cornerRadius ?? 0;
    if (wanted <= 0) return [];

    const smallest = Math.max(0.3, (enclosure === 'outdoor' ? 0 : (form?.ceilingCove ?? 0)) + 0.15);
    const radii = [1, 0.7, 0.5, 0.35].map((scale) => Math.max(smallest, wanted * scale));
    return [...new Set(radii)].filter((radius) => clearOfOpenings(info, corner, radius));
};

/**
 * The floor the rounded corners will take, kept free of furniture from the start: a chunk reserves it
 * before its archetype furnishes the room.
 */
export const cornerReservations = (info: ChunkInfo): Rect[] =>
    corners.flatMap((corner) => {
        const radii = radiusChoices(info, corner);
        return radii === 'none' || !radii.length ? [] : [cornerSquare(corner, radii[0])];
    });

/** Rounds the corner over the largest radius no structure stands in the way of. */
const cornerShape = (context: ChunkContext, corner: Corner): CornerShape => {
    const radii = radiusChoices(context.info, corner);
    if (radii === 'none') return { kind: 'none' };

    const radius = radii.find((choice) => context.isClear(cornerSquare(corner, choice)));
    return radius === undefined ? { kind: 'sharp' } : { kind: 'round', radius };
};

/** How each corner of a room is finished. */
export type CornerPlan = Record<Corner, CornerShape>;

/** Decides every corner before the edge walls go up, so their colliders do not count as clutter. */
export const planCorners = (context: ChunkContext): CornerPlan => ({
    ne: cornerShape(context, 'ne'),
    se: cornerShape(context, 'se'),
    sw: cornerShape(context, 'sw'),
    nw: cornerShape(context, 'nw'),
});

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

const arcPoints = (context: ChunkContext, corner: Corner, radius: number): Vec2[] => {
    const center = arcCenter(corner, radius);
    const start = cornerLayout[corner].angle;
    const count = context.mesh.segments(Math.max(6, Math.round(radius * 7)), 4);
    return Array.from({ length: count + 1 }, (_, index) => {
        const angle = start + (Math.PI / 2) * (index / count);
        return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
    });
};

/** A rounded corner: a curved wall from floor to ceiling (or the lower façade top), solid to walk into. */
const buildRoundedCorner = (context: ChunkContext, corner: Corner, radius: number): void => {
    const { sides } = cornerLayout[corner];
    const arc = arcPoints(context, corner, radius);
    const top = context.isOutdoor
        ? Math.min(...sides.map((side) => edgeWallHeight(context, side)))
        : context.ceilingHeight;
    const bottom = context.isOutdoor ? -0.3 : 0;
    const { wallLower, wallUpper } = context.info.zone.materials;
    const wainscot = context.info.zone.wainscotHeight;
    const smooth = { smooth: true };
    if (wainscot > bottom && wainscot < top) {
        context.mesh.wall(wallLower, arc, [bottom, wainscot], 1, smooth);
        context.mesh.wall(wallUpper, arc, [wainscot, top], 1, smooth);
    } else {
        context.mesh.wall(wainscot >= top ? wallLower : wallUpper, arc, [bottom, top], 1, smooth);
    }
    for (let i = 0; i < arc.length - 1; i++) context.addSegmentCollider(arc[i], arc[i + 1], 0.05);
};

/**
 * A point on the perimeter with the direction a profile grows out from it (longer at a mitred corner)
 * and the wall's normal there, and how far round the room it lies, for textures.
 */
type Station = { point: Vec2; offset: Vec2; normal: Vec2; distance: number };

/** A point of a cove's cross-section: how far out from the wall, how high, its normal, and its length so far. */
type ProfilePoint = { out: number; height: number; normal: Vec2; length: number };

/** A cove's cross-section, and the corner of wall and ceiling (or floor) it hides. */
type Profile = { points: ProfilePoint[]; corner: { out: number; height: number } };

/** A quarter circle from the wall at `height - radius` curving out into the ceiling at `height`. */
const ceilingCoveProfile = (radius: number, height: number, segments: number): Profile => ({
    points: Array.from({ length: segments + 1 }, (_, index) => {
        const angle = Math.PI - (Math.PI / 2) * (index / segments);
        return {
            out: radius + radius * Math.cos(angle),
            height: height - radius + radius * Math.sin(angle),
            normal: [-Math.cos(angle), -Math.sin(angle)],
            length: radius * (Math.PI - angle),
        };
    }),
    corner: { out: 0, height },
});

/** A quarter circle from the wall at `radius` curving down into the floor. */
const floorCoveProfile = (radius: number, segments: number): Profile => ({
    points: Array.from({ length: segments + 1 }, (_, index) => {
        const angle = Math.PI + (Math.PI / 2) * (index / segments);
        return {
            out: radius + radius * Math.cos(angle),
            height: radius + radius * Math.sin(angle) + 0.002,
            normal: [-Math.cos(angle), -Math.sin(angle)],
            length: radius * (angle - Math.PI),
        };
    }),
    corner: { out: 0, height: 0 },
});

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
 * The perimeter as stations, and for each stretch between one station and the next whether the cove runs
 * there: not across `blocked` ranges along a side, nor past a corner where a side is open.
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

/** Maximal stretches of the perimeter the cove runs along; `closed` when it goes all the way round. */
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

const positionOf = (station: Station, out: number, height: number): Vec3 => [
    station.point[0] + station.offset[0] * out,
    height,
    station.point[1] + station.offset[1] * out,
];

const normalOf = (station: Station, point: ProfilePoint): Vec3 => {
    const normal: Vec3 = [station.normal[0] * point.normal[0], point.normal[1], station.normal[1] * point.normal[0]];
    const length = Math.hypot(...normal) || 1;
    return [normal[0] / length, normal[1] / length, normal[2] / length];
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
    // A run that goes nowhere, as round a corner whose both sides are blocked, has no cove to cap. Its
    // caps would have no direction to face, and a surface without a normal shades as NaN.
    if (stations[stations.length - 1].distance - stations[0].distance < 1e-4) return;

    const points = profile.points;
    for (let i = 0; i < stations.length - 1; i++) {
        const [a, b] = [stations[i], stations[i + 1]];
        if (b.distance - a.distance < 1e-4) continue;

        for (let j = 0; j < points.length - 1; j++) {
            const [p, q] = [points[j], points[j + 1]];
            context.mesh.smoothQuad(
                material,
                [
                    positionOf(a, p.out, p.height),
                    positionOf(b, p.out, p.height),
                    positionOf(b, q.out, q.height),
                    positionOf(a, q.out, q.height),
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

    const cap = (station: Station, toward: Station, sign: number) => {
        const direction: Vec2 = [toward.point[0] - station.point[0], toward.point[1] - station.point[1]];
        const length = Math.hypot(...direction) || 1;
        const normal: Vec3 = [(-direction[0] / length) * sign, 0, (-direction[1] / length) * sign];
        const base = positionOf(station, profile.corner.out, profile.corner.height);
        for (let j = 0; j < points.length - 1; j++) {
            const [p, q] = [points[j], points[j + 1]];
            const end = positionOf(station, q.out, q.height);
            context.mesh.quad(material, [base, positionOf(station, p.out, p.height), end, end], normal);
        }
    };
    const distinct = (from: number, step: number) => {
        for (let index = from + step; index >= 0 && index < stations.length; index += step) {
            if (stations[index].distance - stations[from].distance !== 0) return stations[index];
        }
        return stations[from];
    };
    cap(stations[0], distinct(0, 1), 1);
    cap(stations[stations.length - 1], distinct(stations.length - 1, -1), 1);
};

/** Ranges along `side` where `rects` come within `depth` of its wall face. */
const rangesNear = (side: Side, rects: readonly Rect[], depth: number): Vec2[] =>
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

const blockedBy = (
    context: ChunkContext,
    opening: (side: Side, span: Vec2) => Vec2 | undefined,
    rects: readonly Rect[],
    depth: number,
): Record<Side, Vec2[]> => {
    const forSide = (side: Side): Vec2[] => {
        const span = openSpanOf(context.info.edges[side].shape);
        const gap = span && opening(side, span);
        return [...(gap ? [gap] : []), ...rangesNear(side, rects, depth)];
    };
    return { n: forSide('n'), e: forSide('e'), s: forSide('s'), w: forSide('w') };
};

/** An opening's span widened by `pad`, and by its jambs' rounding, so a cove stops before the jamb turns. */
const padded = (context: ChunkContext, side: Side, [start, end]: Vec2, pad: number): Vec2 => {
    const reach = pad + edgeJambRadius(context, side);
    return [start - reach, end + reach];
};

/** Coves under the ceiling and along the floor, where the zone asks for them. Indoors only. */
const buildCoves = (context: ChunkContext, shapes: CornerPlan): void => {
    if (context.isOutdoor) return;

    const { form, materials } = context.info.zone;
    const segments = context.mesh.segments(6, 3);
    const height = context.ceilingHeight;
    const ceilingCove = Math.min(form?.ceilingCove ?? 0, height * 0.25);
    if (ceilingCove > 0) {
        const blocked = blockedBy(
            context,
            (side, span) =>
                edgeOpeningTop(context, side) > height - ceilingCove - 0.02
                    ? padded(context, side, span, 0.02)
                    : undefined,
            context.ceilingHoles,
            ceilingCove + 0.25,
        );
        const profile = ceilingCoveProfile(ceilingCove, height, segments);
        for (const run of runsOf(perimeter(context, shapes, blocked))) sweep(context, materials.ceiling, run, profile);
    }
    const floorCove = form?.floorCove ?? 0;
    if (floorCove > 0) {
        const blocked = blockedBy(
            context,
            (side, span) => padded(context, side, span, context.info.edges[side].shape.kind === 'door' ? 0.25 : 0.02),
            [...context.floorHoles, ...context.raisedFloors],
            floorCove + 0.2,
        );
        const profile = floorCoveProfile(floorCove, segments);
        for (const run of runsOf(perimeter(context, shapes, blocked)))
            sweep(context, materials.wallLower, run, profile);
    }
};

/** Rounds the planned corners and runs the coves. Call after the edge walls are up. */
export const softenRoom = (context: ChunkContext, shapes: CornerPlan): void => {
    for (const corner of corners) {
        const shape = shapes[corner];
        if (shape.kind === 'round') buildRoundedCorner(context, corner, shape.radius);
    }
    buildCoves(context, shapes);
};
