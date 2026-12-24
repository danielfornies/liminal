import { worldConfig } from '../../design/worldConfig';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { boundsOf, closestOnSegment } from '../../shared/geometry';
import { subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import { edgeOpeningTop } from '../walls';
import {
    reserveMass,
    type SweepFinish,
    type Swept,
    sampleWay,
    stopAlong,
    traceField,
    type WayField,
    wayCell,
    wayCells,
} from './sweep';
import { extendSection, footAt, roofAt, standInset, type TunnelSection } from './tunnelSections';

/**
 * A chunk of solid mass with a tunnel bored through it along a way (see `sweep.ts`), lined to a cross-section:
 * a round tube, a vault, a pointed arch. How far a point lies inside the way says where on the section it is,
 * so the lining follows any curve, bend or fork, and halls wider than the tunnel dome up over their middle.
 *
 * Inside each doorway stands a porch, a short square bay with room for the door to swing, and the tunnel
 * opens in its far wall. Where an edge stands open the tunnel's mouth is cut in the face shown to the neighbour.
 */

export type TunnelOptions = {
    /** The way, distances in it true all the way to its middle: the section is read off them. */
    field: WayField;
    section: TunnelSection;
    finish: SweepFinish;
    /** The walls and ceiling of the porches, and the face round each mouth. */
    face: MaterialKey;
};

export type Tunnel = Swept & {
    /** The section, carried on to the middle of the widest hall. */
    points: readonly Vec2[];
    /** How far inside the way a point lies. */
    depthAt: (point: Vec2) => number;
    /** Whether a point is in a porch, where there is no lining. */
    inPorch: (point: Vec2) => boolean;
    /** The height of the roof over a point. */
    roofOver: (point: Vec2) => number;
    /** Lays `material` flat over the floor at `height`, wherever it lies at least `inset` metres inside the way. */
    layStrip: (material: MaterialKey, inset: number, height: number) => void;
};

/** How deep a porch is: clear of a door's leaf standing open. A whole number of cells of the way's grid. */
const porchDepth = 1.2;

/** Bare wall either side of an opening inside its porch, clear of its casing. */
const porchMargin = 0.35;

const size = worldConfig.chunkSize;
const corners = wayCells + 1;

const snapDown = (value: number) => Math.max(0, Math.floor(value / wayCell + 1e-6) * wayCell);
const snapUp = (value: number) => Math.min(size, Math.ceil(value / wayCell - 1e-6) * wayCell);

const porchOf = (context: ChunkContext, side: Side): Rect | undefined => {
    const { shape } = context.info.edges[side];
    const span = openSpanOf(shape);
    if (!span || shape.kind === 'open') return undefined;

    const [a, b] = [snapDown(span[0] - porchMargin), snapUp(span[1] + porchMargin)];
    const far = snapDown(size - porchDepth);
    return {
        n: { x0: a, x1: b, z0: 0, z1: porchDepth },
        s: { x0: a, x1: b, z0: far, z1: size },
        w: { x0: 0, x1: porchDepth, z0: a, z1: b },
        e: { x0: far, x1: size, z0: a, z1: b },
    }[side];
};

const within = (rect: Rect, [x, z]: Vec2, margin = 0): boolean =>
    x > rect.x0 - margin && x < rect.x1 + margin && z > rect.z0 - margin && z < rect.z1 + margin;

/** Distance outside `rect`, or less than 0 inside it. */
const outside = (rect: Rect, [x, z]: Vec2): number => {
    const [dx, dz] = [Math.max(rect.x0 - x, x - rect.x1), Math.max(rect.z0 - z, z - rect.z1)];
    return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
};

/** A corner of the lining: where it stands on the floor plan and how far inside the way. */
type Spot = { x: number; z: number; depth: number };

const mix = (a: Spot, b: Spot, share: number): Spot => ({
    x: a.x + (b.x - a.x) * share,
    z: a.z + (b.z - a.z) * share,
    depth: a.depth + (b.depth - a.depth) * share,
});

/** The part of a convex `outline` where `inside` is not negative, `inside` changing evenly across it. */
const clipOutline = (outline: readonly Spot[], inside: (spot: Spot) => number): Spot[] => {
    const kept: Spot[] = [];
    for (let i = 0; i < outline.length; i++) {
        const [a, b] = [outline[i], outline[(i + 1) % outline.length]];
        const [da, db] = [inside(a), inside(b)];
        if (da >= 0) kept.push(a);
        if (da > 0 !== db > 0 && da !== db && da !== 0 && db !== 0) kept.push(mix(a, b, da / (da - db)));
    }
    return kept;
};

/** One straight piece of the section, its ends' facings eased into the pieces beside it where they bend gently. */
type Band = {
    from: Vec2;
    to: Vec2;
    normals: [Vec2, Vec2];
    /** Metres round the section from the floor to either end. */
    round: Vec2;
    material: MaterialKey;
    /** Over the middle of a hall wider than the tunnel, where the pattern lies square instead of along the walls. */
    overHall: boolean;
};

/** Pieces of the section that turn less than this into one another, in radians, are shaded as one curve. */
const smoothTurn = 0.45;

const facingOf = ([s0, h0]: Vec2, [s1, h1]: Vec2): Vec2 => {
    const length = Math.hypot(s1 - s0, h1 - h0) || 1;
    return [(h1 - h0) / length, -(s1 - s0) / length];
};

/** The section as bands to draw, cut where the lower finish gives way to the upper. */
const bandsOf = (points: readonly Vec2[], half: number, { lower, upper, wainscot }: SweepFinish): Band[] => {
    const cut = points.flatMap((point, i): Vec2[] => {
        const next = points[i + 1];
        if (!next || lower === upper || point[1] >= wainscot - 1e-6 || next[1] <= wainscot + 1e-6) return [point];

        const share = (wainscot - point[1]) / (next[1] - point[1]);
        return [point, [point[0] + (next[0] - point[0]) * share, wainscot]];
    });
    const pieces = cut
        .slice(1)
        .map((to, i) => ({ from: cut[i], to }))
        .filter(({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]) > 1e-5);
    const facings = pieces.map(({ from, to }) => facingOf(from, to));
    const eased = (a: Vec2, b: Vec2 | undefined): Vec2 => {
        if (!b || a[0] * b[0] + a[1] * b[1] < Math.cos(smoothTurn)) return a;

        const length = Math.hypot(a[0] + b[0], a[1] + b[1]);
        return [(a[0] + b[0]) / length, (a[1] + b[1]) / length];
    };
    let travelled = 0;
    return pieces.map(({ from, to }, i) => {
        const start = travelled;
        travelled += Math.hypot(to[0] - from[0], to[1] - from[1]);
        return {
            from,
            to,
            normals: [eased(facings[i], facings[i - 1]), eased(facings[i], facings[i + 1])],
            round: [start, travelled],
            material: (from[1] + to[1]) / 2 < wainscot ? lower : upper,
            overHall: Math.min(from[0], to[0]) >= half - 1e-6,
        };
    });
};

/** A wall of the way with how far along it each of its points lies, for the lining's pattern to run along. */
type Course = { wall: readonly Vec2[]; travelled: number[] };

const courseOf = (wall: readonly Vec2[]): Course => {
    const travelled = [0];
    for (let i = 1; i < wall.length; i++)
        travelled.push(travelled[i - 1] + Math.hypot(wall[i][0] - wall[i - 1][0], wall[i][1] - wall[i - 1][1]));
    return { wall, travelled };
};

/** Where the course nearest `point` passes it: which piece of which course. */
const nearestPiece = (courses: readonly Course[], point: Vec2): { course: Course; piece: number } | undefined => {
    let best: { course: Course; piece: number } | undefined;
    let nearest = Number.POSITIVE_INFINITY;
    const [x, z] = point;
    for (const course of courses)
        for (let piece = 0; piece + 1 < course.wall.length; piece++) {
            const [a, b] = [course.wall[piece], course.wall[piece + 1]];
            // No nearer than the box round it, which is far quicker to tell for the many pieces far off.
            const aside = Math.max(Math.min(a[0], b[0]) - x, x - Math.max(a[0], b[0]), 0);
            const beyond = Math.max(Math.min(a[1], b[1]) - z, z - Math.max(a[1], b[1]), 0);
            if (aside * aside + beyond * beyond >= nearest) continue;

            const on = closestOnSegment(point, a, b);
            const distance = (on[0] - x) ** 2 + (on[1] - z) ** 2;
            if (distance < nearest) [nearest, best] = [distance, { course, piece }];
        }
    return best;
};

/** How far along `course` a point passes, looked for round `piece` alone so one triangle never tears. */
const alongCourse = ({ wall, travelled }: Course, piece: number, point: Vec2): number => {
    let [nearest, along] = [Number.POSITIVE_INFINITY, 0];
    for (let i = Math.max(0, piece - 3); i <= Math.min(wall.length - 2, piece + 3); i++) {
        const [x, z] = closestOnSegment(point, wall[i], wall[i + 1]);
        const distance = (x - point[0]) ** 2 + (z - point[1]) ** 2;
        if (distance < nearest - 1e-9)
            [nearest, along] = [distance, travelled[i] + Math.hypot(x - wall[i][0], z - wall[i][1])];
    }
    return along;
};

/** The way's depths on its grid, and the way inwards at every corner of it. */
type Depths = { values: Float32Array; inwards: (x: number, z: number) => Vec2 };

const depthsOf = (field: WayField): Depths => {
    const values = sampleWay(field).map((value) => -value);
    const at = (i: number, j: number) =>
        values[Math.min(corners - 1, Math.max(0, j)) * corners + Math.min(corners - 1, Math.max(0, i))];
    const slope = (i: number, j: number): Vec2 => [at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)];
    return {
        values,
        inwards: (x, z) => {
            const [u, v] = [x / wayCell, z / wayCell];
            const [i, j] = [Math.min(wayCells - 1, Math.floor(u)), Math.min(wayCells - 1, Math.floor(v))];
            const [s, t] = [u - i, v - j];
            const [a, b, c, d] = [slope(i, j), slope(i + 1, j), slope(i, j + 1), slope(i + 1, j + 1)];
            const blend = (k: 0 | 1) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (c[k] * (1 - s) + d[k] * s) * t;
            const [gx, gz] = [blend(0), blend(1)];
            const length = Math.hypot(gx, gz);
            // On the very ridge of the roof no way leads inwards: there it faces straight down whichever is picked.
            return length < 1e-6 ? [1, 0] : [gx / length, gz / length];
        },
    };
};

/** The two triangles each cell of the grid is halved into, outside every porch and reaching into the way. */
const trianglesOf = ({ values }: Depths, porches: readonly Rect[]): Spot[][] => {
    const triangles: Spot[][] = [];
    const spot = (i: number, j: number): Spot => ({
        x: i * wayCell,
        z: j * wayCell,
        depth: values[j * corners + i],
    });
    for (let j = 0; j < wayCells; j++)
        for (let i = 0; i < wayCells; i++) {
            const middle: Vec2 = [(i + 0.5) * wayCell, (j + 0.5) * wayCell];
            if (porches.some((porch) => within(porch, middle))) continue;

            const [a, b, c, d] = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)];
            if (Math.max(a.depth, b.depth, c.depth, d.depth) <= 0) continue;

            // Halved the way the ridges and corners of the way run, so they come out unbroken.
            const falls = Math.abs(a.depth - c.depth) <= Math.abs(b.depth - d.depth);
            triangles.push(
                ...(falls
                    ? [
                          [a, b, c],
                          [a, c, d],
                      ]
                    : [
                          [a, b, d],
                          [b, c, d],
                      ]),
            );
        }
    return triangles;
};

type LiningCorner = { point: Vec3; normal: Vec3; uv: Vec2 };

/** The corner of `band` over `spot`, `share` of the way from its lower end to its upper. */
const liningCorner = (
    depths: Depths,
    band: Band,
    along: (spot: Spot) => number,
    spot: Spot,
    share: number,
): LiningCorner => {
    const [repeatAlong, repeatRound] = repeatMetersOf(band.material);
    const [gx, gz] = depths.inwards(spot.x, spot.z);
    const inward = band.normals[0][0] * (1 - share) + band.normals[1][0] * share;
    const up = band.normals[0][1] * (1 - share) + band.normals[1][1] * share;
    const length = Math.hypot(inward, up) || 1;
    const round = band.round[0] + (band.round[1] - band.round[0]) * share;
    return {
        point: [spot.x, band.from[1] + (band.to[1] - band.from[1]) * share, spot.z],
        normal: [(gx * inward) / length, up / length, (gz * inward) / length],
        uv: band.overHall
            ? [spot.x / repeatAlong, spot.z / repeatRound]
            : [along(spot) / repeatAlong, round / repeatRound],
    };
};

/** An upright piece of the section, standing on the one line of the way at its depth. */
const drawUpright = (
    { mesh }: ChunkContext,
    triangle: readonly Spot[],
    band: Band,
    cornerAt: (spot: Spot, share: number) => LiningCorner,
): void => {
    const near = band.from[0];
    const ends: Spot[] = [];
    for (let i = 0; i < 3; i++) {
        const [a, b] = [triangle[i], triangle[(i + 1) % 3]];
        if (a.depth > near !== b.depth > near) ends.push(mix(a, b, (near - a.depth) / (b.depth - a.depth)));
    }
    if (ends.length !== 2 || Math.hypot(ends[0].x - ends[1].x, ends[0].z - ends[1].z) < 1e-5) return;

    const [a, b, c, d] = [cornerAt(ends[0], 0), cornerAt(ends[1], 0), cornerAt(ends[1], 1), cornerAt(ends[0], 1)];
    mesh.smoothQuad(
        band.material,
        [a.point, b.point, c.point, d.point],
        [a.normal, b.normal, c.normal, d.normal],
        [a.uv, b.uv, c.uv, d.uv],
    );
};

/** A sloping piece of the section over the part of `triangle` that lies between the depths of its ends. */
const drawSlope = (
    { mesh }: ChunkContext,
    triangle: readonly Spot[],
    band: Band,
    cornerAt: (spot: Spot, share: number) => LiningCorner,
): void => {
    const [near, far] = [Math.min(band.from[0], band.to[0]), Math.max(band.from[0], band.to[0])];
    const deepEnough = clipOutline(triangle, ({ depth }) => depth - near);
    const outline = clipOutline(deepEnough, ({ depth }) => far - depth).map((spot) =>
        cornerAt(spot, (spot.depth - band.from[0]) / (band.to[0] - band.from[0])),
    );
    for (let i = 1; i + 1 < outline.length; i++) {
        const [a, b, c] = [outline[0], outline[i], outline[i + 1]];
        const area = (b.point[0] - a.point[0]) * (c.point[2] - a.point[2]);
        if (Math.abs(area - (c.point[0] - a.point[0]) * (b.point[2] - a.point[2])) < 1e-9) continue;

        mesh.smoothTriangle(
            band.material,
            [a.point, b.point, c.point],
            [a.normal, b.normal, c.normal],
            [0, 1, 0],
            [a.uv, b.uv, c.uv],
        );
    }
};

/** Lines the way: every band of the section laid along the way at its depth. */
const drawLining = (
    context: ChunkContext,
    depths: Depths,
    bands: readonly Band[],
    courses: readonly Course[],
    porches: readonly Rect[],
): void => {
    for (const triangle of trianglesOf(depths, porches)) {
        const low = Math.min(...triangle.map(({ depth }) => depth));
        const high = Math.max(...triangle.map(({ depth }) => depth));
        const [a, b, c] = triangle;
        const nearest = nearestPiece(courses, [(a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3]);
        const along = (spot: Spot) => (nearest ? alongCourse(nearest.course, nearest.piece, [spot.x, spot.z]) : spot.x);
        for (const band of bands) {
            const [near, far] = [Math.min(band.from[0], band.to[0]), Math.max(band.from[0], band.to[0])];
            if (far < low || near > high) continue;

            const cornerAt = (spot: Spot, share: number) => liningCorner(depths, band, along, spot, share);
            if (far - near < 1e-5) drawUpright(context, triangle, band, cornerAt);
            else drawSlope(context, triangle, band, cornerAt);
        }
    }
};

/** A straight line of wall the tunnel opens through, on the way's grid, from one end to the other. */
type MouthLine = { from: Vec2; to: Vec2; normal: Vec2; top: number };

/** The wall along `line` round the tunnel's section wherever the tunnel crosses it: over its roof, and round its feet. */
const drawMouthWall = (
    context: ChunkContext,
    { from, to, normal, top }: MouthLine,
    points: readonly Vec2[],
    { values }: Depths,
    material: MaterialKey,
    beyond: (point: Vec2) => boolean,
): void => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const steps = Math.round(length / wayCell);
    const heading: Vec2 = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const pointAt = (step: number): Vec2 => [
        from[0] + heading[0] * step * wayCell,
        from[1] + heading[1] * step * wayCell,
    ];
    const depthAt = (step: number): number => {
        const [x, z] = pointAt(step);
        return values[Math.round(z / wayCell) * corners + Math.round(x / wayCell)];
    };
    const face = (a: number, b: number, [bottomA, bottomB]: Vec2, [topA, topB]: Vec2) => {
        if (topA - bottomA < 1e-4 && topB - bottomB < 1e-4) return;

        const [[ax, az], [bx, bz]] = [pointAt(a), pointAt(b)];
        const upright: Vec3 = [normal[0], 0, normal[1]];
        context.mesh.quad(
            material,
            [
                [ax, bottomA, az],
                [bx, bottomB, bz],
                [bx, topB, bz],
                [ax, topA, az],
            ],
            upright,
        );
    };
    const insets = [0, ...points.map(([inset]) => inset)];
    for (let step = 0; step < steps; step++) {
        const middle = pointAt(step + 0.5);
        if (beyond(middle)) continue;

        const [d0, d1] = [depthAt(step), depthAt(step + 1)];
        const breaks = [0, 1, ...insets.map((inset) => (inset - d0) / (d1 - d0))]
            .filter((share) => share >= 0 && share <= 1)
            .sort((a, b) => a - b);
        for (let i = 0; i + 1 < breaks.length; i++) {
            const [u0, u1] = [breaks[i], breaks[i + 1]];
            if (u1 - u0 < 1e-6) continue;

            const [a, b] = [step + u0, step + u1];
            const inner = (u0 + u1) / 2;
            if (d0 + (d1 - d0) * inner <= 0) {
                face(a, b, [0, 0], [top, top]);
                continue;
            }
            // Read a hair inside the piece at either end, so a step in the section is read from its own side.
            const depths = [u0 + (inner - u0) * 1e-4, u1 + (inner - u1) * 1e-4].map((u) => d0 + (d1 - d0) * u);
            const roofs = depths.map((depth) => roofAt(points, depth)) as Vec2;
            face(a, b, [Math.min(roofs[0], top), Math.min(roofs[1], top)], [top, top]);
            face(a, b, [0, 0], depths.map((depth) => footAt(points, depth)) as Vec2);
        }
    }
};

/** The walls and ceiling of the porches, open to the tunnel and to one another. */
const drawPorches = (
    context: ChunkContext,
    porches: readonly { side: Side; rect: Rect }[],
    top: number,
    points: readonly Vec2[],
    depths: Depths,
    face: MaterialKey,
): void => {
    for (const { side, rect } of porches) {
        const { x0, x1, z0, z1 } = rect;
        const lines: { on: Side; line: MouthLine }[] = [
            { on: 'n', line: { from: [x0, z0], to: [x1, z0], normal: [0, 1], top } },
            { on: 's', line: { from: [x0, z1], to: [x1, z1], normal: [0, -1], top } },
            { on: 'w', line: { from: [x0, z0], to: [x0, z1], normal: [1, 0], top } },
            { on: 'e', line: { from: [x1, z0], to: [x1, z1], normal: [-1, 0], top } },
        ];
        const inOther = (normal: Vec2) => (point: Vec2) =>
            porches.some(
                (other) =>
                    other.side !== side &&
                    within(other.rect, [point[0] - normal[0] * 0.01, point[1] - normal[1] * 0.01]),
            );
        for (const { on, line } of lines)
            if (on !== side) drawMouthWall(context, line, points, depths, face, inOther(line.normal));
        if (!context.isOutdoor && top < context.ceilingHeight - 1e-3) context.mesh.level(face, rect, top, 'down');
    }
};

/** The face shown to a neighbour across an open edge, the tunnel's mouth cut in it. */
const openFace = (side: Side, top: number): MouthLine =>
    ({
        n: { from: [0, 0], to: [size, 0], normal: [0, -1], top },
        s: { from: [0, size], to: [size, size], normal: [0, 1], top },
        w: { from: [0, 0], to: [0, size], normal: [-1, 0], top },
        e: { from: [size, 0], to: [size, size], normal: [1, 0], top },
    })[side] as MouthLine;

/**
 * Bores a tunnel lined to `section` along the way `field` draws through a mass filling the chunk: its lining,
 * its porches, the faces it shows across open edges, its roof out of doors, its colliders, and the mass kept
 * from furniture. The shell adds the floor, the ceiling over it all and the edge walls.
 */
export const buildTunnel = (context: ChunkContext, { field, section, finish, face }: TunnelOptions): Tunnel => {
    const depths = depthsOf(field);
    const deepest = depths.values.reduce((most, value) => Math.max(most, value), 0);
    const highest = context.ceilingHeight - 0.04;
    const points = extendSection(section, deepest, highest);
    const porches = sides.flatMap((side) => {
        const rect = porchOf(context, side);
        return rect ? [{ side, rect }] : [];
    });
    const rects = porches.map(({ rect }) => rect);
    const over = Math.max(section.crown, ...porches.map(({ side }) => edgeOpeningTop(context, side))) + 0.25;
    const porchTop = context.isOutdoor || over > highest ? context.ceilingHeight : over;

    const courses = traceField(field)
        .filter((wall) => wall.length > 1)
        .map(courseOf);
    drawLining(context, depths, bandsOf(points, section.points[section.points.length - 1][0], finish), courses, rects);
    drawPorches(context, porches, porchTop, points, depths, face);
    for (const side of sides)
        if (context.info.edges[side].shape.kind === 'open')
            drawMouthWall(context, openFace(side, context.ceilingHeight), points, depths, face, () => false);
    if (context.isOutdoor)
        for (const rect of subtractRects({ x0: 0, z0: 0, x1: size, z1: size }, rects))
            context.mesh.level(face, rect, context.ceilingHeight, 'up');

    context.liningCrown = section.crown;
    const standing = standInset(points);
    const floor: WayField = (point) =>
        Math.min(field(point) + standing, ...rects.map((rect) => outside(rect, point))) || 1e-6;
    const walls = traceField(floor).filter((wall) => wall.length > 1);
    for (const wall of walls) stopAlong(context, wall, [0, context.ceilingHeight]);
    reserveMass(context, sampleWay(floor));
    return {
        walls,
        isOpen: (point) => floor(point) < 0,
        points,
        depthAt: (point) => -field(point),
        inPorch: (point) => rects.some((rect) => within(rect, point, 0.05)),
        roofOver: (point) =>
            rects.some((rect) => within(rect, point)) ? porchTop : roofAt(points, Math.max(0, -field(point))),
        layStrip: (material, inset, height) => {
            for (const triangle of trianglesOf(depths, rects)) {
                const outline = clipOutline(triangle, ({ depth }) => depth - inset);
                if (outline.length < 3) continue;

                const flat = outline.map(({ x, z }): Vec2 => [x, z]);
                const { x0, z0, x1, z1 } = boundsOf(flat);
                if (Math.min(x1 - x0, z1 - z0) > 1e-3) context.mesh.polygon(material, flat, height, 'up');
            }
        },
    };
};

/**
 * The paths along the lining `inset` in from its widest line, outside the porches: one for every wall of the way,
 * bending where it bends. `inset` is measured on the floor plan.
 */
export const pathsAlong = (tunnel: Pick<Tunnel, 'depthAt' | 'inPorch'>, inset: number): Vec2[][] =>
    traceField((point) => inset - tunnel.depthAt(point)).flatMap((chain) => {
        const runs: Vec2[][] = [[]];
        for (let i = 0; i < chain.length; i++) {
            const [point, next] = [chain[i], chain[i + 1]];
            if (!tunnel.inPorch(point)) runs[runs.length - 1].push(point);
            if (!next || tunnel.inPorch(point) === tunnel.inPorch(next)) continue;

            // Halves the piece that crosses into a porch down to where it does.
            let [clear, covered] = tunnel.inPorch(point) ? [next, point] : [point, next];
            for (let step = 0; step < 10; step++) {
                const middle: Vec2 = [(clear[0] + covered[0]) / 2, (clear[1] + covered[1]) / 2];
                if (tunnel.inPorch(middle)) covered = middle;
                else clear = middle;
            }
            if (tunnel.inPorch(point)) runs.push([clear]);
            else runs[runs.length - 1].push(clear);
        }
        return runs.filter((run) => {
            const { x0, z0, x1, z1 } = boundsOf(run.length ? run : [[0, 0]]);
            return run.length > 1 && Math.hypot(x1 - x0, z1 - z0) > 0.6;
        });
    });
