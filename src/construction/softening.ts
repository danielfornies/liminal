import { frontOn } from '../design/fronts';
import { worldConfig } from '../design/worldConfig';
import { rectOf } from '../shared/rect';
import type { ChunkInfo } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import type { Side } from '../types/world';
import type { WallLean } from '../types/zones';
import { borderOf } from './borderOf';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf } from './edgeFrame';
import {
    arcPoints,
    bySide,
    type Corner,
    type CornerPlan,
    type CornerShape,
    cornerLayout,
    corners,
    obstructedRanges,
    type Profile,
    type ProfilePoint,
    padded,
    rangesNear,
    sweepRound,
    wallAt,
} from './perimeter';
import { edgeOpeningTop, edgeWallHeight } from './walls';

/**
 * Takes the box out of a room: rounds the corners where two solid walls meet, and runs coves where walls
 * meet the ceiling and the floor, all as the zone's `form` asks. In a hall, the walls lean in over the
 * room instead of meeting the ceiling in a cove.
 */

const { chunkSize: size, wallHalfThickness: half } = worldConfig;

/** Gap kept between a rounded corner and an opening along either of its walls. */
const openingClearance = 0.4;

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
 * corner; `none` where a side is open, or has a border in place of its wall, and there is no corner at all.
 */
const radiusChoices = (info: ChunkInfo, corner: Corner): number[] | 'none' => {
    if (!cornerLayout[corner].sides.every((side) => wallAt(info, side) && !borderOf({ info }, side))) return 'none';

    const { form, enclosure } = info.zone;
    const wanted = form?.cornerRadius ?? 0;
    // A building with a front of its own is square to the ground it stands on.
    const isBuilt = cornerLayout[corner].sides.some((side) =>
        frontOn(info.record.zone, info.edges[side].neighbor.zone),
    );
    if (wanted <= 0 || isBuilt) return [];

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

/** Decides every corner before the edge walls go up, so their colliders do not count as clutter. */
export const planCorners = (context: ChunkContext): CornerPlan => ({
    ne: cornerShape(context, 'ne'),
    se: cornerShape(context, 'se'),
    sw: cornerShape(context, 'sw'),
    nw: cornerShape(context, 'nw'),
});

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

const leanConfig = {
    /** A lean springs no lower than this, so nobody walking along the wall meets it, nor anything against it. */
    lowestSpringing: 2.8,
    /** Less of a lean than this is left as a plumb wall under a cove. */
    smallestRise: 0.6,
} as const;

/**
 * The section of a lean from the wall at `springing` to the ceiling at `height`, `reach` in from the wall:
 * a straight slope; a quarter ellipse whose head runs level into the ceiling; or an arc struck from the
 * springing's level, which meets the ceiling at an angle.
 */
const leanProfile = ({ shape, reach }: WallLean, springing: number, height: number, segments: number): Profile => {
    const rise = height - springing;
    const corner = { out: 0, height };
    if (shape === 'straight') {
        const length = Math.hypot(reach, rise);
        const normal: Vec2 = [rise / length, -reach / length];
        return {
            points: [
                { out: 0, height: springing, normal, length: 0 },
                { out: reach, height, normal, length },
            ],
            corner,
        };
    }
    // A pointed arc's centre lies level with the springing, as far out as its radius, which is wider than
    // the reach; one rising less than it reaches would pass over the top, so it curves over as a barrel.
    const radius = (reach * reach + rise * rise) / (2 * reach);
    const pointed = shape === 'pointed' && rise >= reach;
    const widest = pointed ? Math.asin(rise / radius) : Math.PI / 2;
    const sample = (t: number): { out: number; height: number; normal: Vec2 } => {
        const angle = t * widest;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        if (pointed) return { out: radius * (1 - cos), height: springing + radius * sin, normal: [cos, -sin] };

        const normal: Vec2 = [rise * cos, -reach * sin];
        const length = Math.hypot(...normal);
        return {
            out: reach * (1 - cos),
            height: springing + rise * sin,
            normal: [normal[0] / length, normal[1] / length],
        };
    };
    const points: ProfilePoint[] = [];
    for (let index = 0; index <= segments; index++) {
        const point = sample(index / segments);
        const previous = points[points.length - 1];
        const length = previous
            ? previous.length + Math.hypot(point.out - previous.out, point.height - previous.height)
            : 0;
        points.push({ ...point, length });
    }
    return { points, corner };
};

/** How high a head's section stands `out` metres from the wall, along its profile. */
const headHeightAt = ({ points }: Profile, out: number): number => {
    const index = points.findIndex((point) => point.out >= out);
    if (index <= 0) return index === 0 ? points[0].height : points[points.length - 1].height;

    const [a, b] = [points[index - 1], points[index]];
    return a.height + ((b.height - a.height) * (out - a.out)) / Math.max(1e-6, b.out - a.out);
};

/**
 * How the walls of a room meet its ceiling: plumb all the way, or plumb up to `springing` and then along
 * `profile` to the ceiling, `reach` metres in from the wall, under a cove or as a hall's walls lean in.
 */
export type WallHead =
    | { kind: 'plumb'; springing: number }
    | { kind: 'cove'; springing: number; reach: number; profile: Profile }
    | { kind: 'lean'; lean: WallLean; springing: number; reach: number; profile: Profile };

/**
 * Whether the room is a hall, one no walls of its own divide, so that its walls may lean. Ask before the
 * edge walls go up, since their colliders count as walls.
 */
export const isHall = (context: ChunkContext): boolean => !context.isOutdoor && !context.isDivided;

/**
 * The head a room's walls take: a lean in a hall whose zone leans, a cove where its zone has one, plumb
 * outdoors. Ask before the edge walls go up, as {@link isHall} does.
 */
export const wallHeadOf = (context: ChunkContext): WallHead => {
    const { form } = context.info.zone;
    const height = context.ceilingHeight;
    if (context.isOutdoor) return { kind: 'plumb', springing: height };

    const lean = form?.lean;
    const springing = lean ? Math.max(height - lean.rise, leanConfig.lowestSpringing) : height;
    if (lean && isHall(context) && height - springing >= leanConfig.smallestRise) {
        const segments = context.mesh.segments(lean.shape === 'straight' ? 1 : 10, 4);
        const profile = leanProfile(lean, springing, height, segments);
        return { kind: 'lean', lean, springing, reach: lean.reach, profile };
    }
    const cove = Math.min(form?.ceilingCove ?? 0, height * 0.25);
    if (cove <= 0) return { kind: 'plumb', springing: height };

    const profile = ceilingCoveProfile(cove, height, context.mesh.segments(6, 3));
    return { kind: 'cove', springing: height - cove, reach: cove, profile };
};

/** How far `position` stands out from the face of the wall at `side`. */
const outFrom = (side: Side, [x, , z]: Vec3): number =>
    ({ n: z - half, s: size - half - z, w: x - half, e: size - half - x })[side];

/**
 * The stretches along each wall a lean must stop short of: the opening, if it reaches the springing;
 * whatever hangs on the wall up there; structure standing high within its reach, such as a column, a
 * stair or a gallery; a hole in the ceiling; and a lamp the lean would hide.
 */
const leanBlocked = (context: ChunkContext, { springing, reach, profile }: Extract<WallHead, { kind: 'lean' }>) => {
    const depth = reach + 0.25;
    return bySide((side) => {
        const hidden = context.lights.filter(({ position }) => {
            const out = outFrom(side, position);
            return out < depth && position[1] > headHeightAt(profile, Math.max(0, out)) - 0.3;
        });
        const lamps = hidden.map(({ position: [x, , z] }) => rectOf(x - 0.3, z - 0.3, x + 0.3, z + 0.3));
        return [
            ...obstructedRanges(context, side, depth, [springing, context.ceilingHeight]),
            ...rangesNear(side, lamps, depth),
        ];
    });
};

/**
 * The head of the walls, cove or lean, under the ceiling, and the cove along the floor, where the zone
 * asks for them. Indoors only.
 */
const buildHeads = (context: ChunkContext, shapes: CornerPlan, head: WallHead): void => {
    const { form, materials } = context.info.zone;
    if (head.kind === 'lean') {
        // A straight lean is the wall itself, sloping; a vault belongs with the ceiling.
        const material = head.lean.shape === 'straight' ? materials.wallUpper : materials.ceiling;
        sweepRound(context, shapes, leanBlocked(context, head), material, head.profile);
    } else if (head.kind === 'cove') {
        const blocked = bySide((side) => {
            const span = openSpanOf(context.info.edges[side].shape);
            const opening =
                span && edgeOpeningTop(context, side) > head.springing - 0.02
                    ? [padded(context, side, span, 0.02)]
                    : [];
            return [...opening, ...rangesNear(side, context.ceilingHoles, head.reach + 0.25)];
        });
        sweepRound(context, shapes, blocked, materials.ceiling, head.profile);
    }
    const floorCove = form?.floorCove ?? 0;
    if (floorCove > 0) {
        const blocked = bySide((side) => {
            const span = openSpanOf(context.info.edges[side].shape);
            const pad = context.info.edges[side].shape.kind === 'door' ? 0.25 : 0.02;
            return [
                ...(span ? [padded(context, side, span, pad)] : []),
                ...rangesNear(side, [...context.floorHoles, ...context.raisedFloors], floorCove + 0.2),
            ];
        });
        sweepRound(
            context,
            shapes,
            blocked,
            materials.wallLower,
            floorCoveProfile(floorCove, context.mesh.segments(6, 3)),
        );
    }
};

/**
 * Rounds the planned corners and gives the walls their `head` (see {@link wallHeadOf}): a cove, or in a
 * hall a lean. Call after the edge walls are up.
 */
export const softenRoom = (context: ChunkContext, shapes: CornerPlan, head: WallHead): void => {
    for (const corner of corners) {
        const shape = shapes[corner];
        if (shape.kind === 'round') buildRoundedCorner(context, corner, shape.radius);
    }
    if (!context.isOutdoor) buildHeads(context, shapes, head);
};
