import { openingConfig, worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import type { MaterialKey } from '../materials/materialCatalog';
import { clamp } from '../shared/math';
import type { Axis, Vec2, Vec3 } from '../types/geometry';
import type { Side } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from './edgeFrame';
import { addThreshold } from './elements/doors';
import type { BoxFace } from './MeshBatcher';

/**
 * A gap in a wall, `start` to `end` metres along it, open from `bottom` (the floor, by default) up to
 * `height`. Below a raised opening the wall stands as a sill. With an `arch`, `height` is where the arch
 * springs from the jambs and its head curves up to `crown`. Heights are from the floor plane.
 */
export type WallOpening = { start: number; end: number; height: number; bottom?: number; arch?: { crown: number } };

export type WallFinish = { lower: MaterialKey; upper: MaterialKey; wainscotHeight: number };

export type WallRun = {
    axis: Axis;
    /** Extent along the axis. */
    along: Vec2;
    /** Extent across the axis: the wall's thickness. */
    across: Vec2;
    openings: WallOpening[];
    height: number;
    /** Where the wall's foot is, below the floor plane where open ground falls away; 0 by default. */
    bottom?: number;
    finish: WallFinish;
};

/**
 * A solid piece of a wall run, from `bottom` up to `top` (the wall's height when left out). Headers are
 * the pieces above openings, arched ones above their crown; sills, the pieces below raised ones.
 */
export type WallSegment = {
    start: number;
    end: number;
    bottom: number;
    top?: number;
    isHeader: boolean;
    isSill?: boolean;
    arch?: ArchHead;
};

/** The arched head of an opening, spanning the whole opening from `start` to `end`. */
export type ArchHead = { start: number; end: number; springing: number; crown: number };

/**
 * What the rules for a chunk's edge walls read: the chunk's plan, its ceiling and ground. A chunk being
 * built is one, and so is the stand-in drawn for a chunk too far off to build.
 */
export type EdgeOwner = Pick<ChunkContext, 'info' | 'isOutdoor' | 'ceilingHeight' | 'size' | 'groundHeight'>;

/** Splits a wall into full-height pieces between openings, header pieces above them and sills below. */
export const wallSegments = (
    [from, to]: Vec2,
    openings: readonly WallOpening[],
    height: number,
    foot = 0,
): WallSegment[] => {
    const segments: WallSegment[] = [];
    let cursor = from;
    for (const opening of [...openings].sort((a, b) => a.start - b.start)) {
        if (opening.start > cursor) segments.push({ start: cursor, end: opening.start, bottom: foot, isHeader: false });
        const sill = opening.bottom ?? 0;
        if (sill > foot + 0.005)
            segments.push({
                start: Math.max(cursor, opening.start),
                end: opening.end,
                bottom: foot,
                top: sill,
                isHeader: false,
                isSill: true,
            });
        if (opening.height < height - 0.01) {
            const crown = Math.min(opening.arch?.crown ?? opening.height, height);
            segments.push({
                start: Math.max(cursor, opening.start),
                end: opening.end,
                bottom: crown,
                isHeader: true,
                ...(opening.arch
                    ? { arch: { start: opening.start, end: opening.end, springing: opening.height, crown } }
                    : {}),
            });
        }
        cursor = Math.max(cursor, opening.end);
    }
    if (cursor < to) segments.push({ start: cursor, end: to, bottom: foot, isHeader: false });
    return segments.filter((segment) => segment.end - segment.start > 0.005);
};

/** Points along an arch's curve: a segment of a circle through both springings and the crown. */
export const archCurve = ({ start, end, springing, crown }: ArchHead, segments: number): Vec2[] => {
    const halfChord = (end - start) / 2;
    const rise = crown - springing;
    const radius = (halfChord * halfChord + rise * rise) / (2 * rise);
    const middle = (start + end) / 2;
    const centerHeight = crown - radius;
    return Array.from({ length: segments + 1 }, (_, index) => {
        const along = start + ((end - start) * index) / segments;
        const offset = Math.min(radius, Math.abs(along - middle));
        return [along, centerHeight + Math.sqrt(radius * radius - offset * offset)];
    });
};

/**
 * The arched part of a header: both faces between the curve and the crown, and the curved soffit under it.
 */
const buildArch = (context: ChunkContext, run: WallRun, arch: ArchHead, material: MaterialKey) => {
    const [t0, t1] = run.across;
    const toChunk = (along: number, height: number, across: number): Vec3 =>
        run.axis === 'x' ? [along, height, across] : [across, height, along];
    const acrossNormal = (sign: number): Vec3 => (run.axis === 'x' ? [0, 0, sign] : [sign, 0, 0]);
    const curve = archCurve(arch, context.mesh.segments(14, 6));
    const halfChord = (arch.end - arch.start) / 2;
    const rise = arch.crown - arch.springing;
    const radius = (halfChord * halfChord + rise * rise) / (2 * rise);
    const center: Vec2 = [(arch.start + arch.end) / 2, arch.crown - radius];
    // Towards the circle's centre: down and in, under the curve.
    const soffitNormal = ([along, height]: Vec2): Vec3 => {
        const [nAlong, nHeight] = [(center[0] - along) / radius, (center[1] - height) / radius];
        return run.axis === 'x' ? [nAlong, nHeight, 0] : [0, nHeight, nAlong];
    };
    for (let i = 0; i < curve.length - 1; i++) {
        const [a, b] = [curve[i], curve[i + 1]];
        for (const [index, across] of [t0, t1].entries()) {
            context.mesh.quad(
                material,
                [
                    toChunk(a[0], a[1], across),
                    toChunk(b[0], b[1], across),
                    toChunk(b[0], arch.crown, across),
                    toChunk(a[0], arch.crown, across),
                ],
                acrossNormal(index === 0 ? -1 : 1),
            );
        }
        context.mesh.smoothQuad(
            material,
            [toChunk(a[0], a[1], t0), toChunk(b[0], b[1], t0), toChunk(b[0], b[1], t1), toChunk(a[0], a[1], t1)],
            [soffitNormal(a), soffitNormal(b), soffitNormal(b), soffitNormal(a)],
        );
    }
};

/** Whether the ground anywhere along `segment` of `run` lies level with its top. */
const meetsGround = (context: ChunkContext, run: WallRun, segment: WallSegment): boolean => {
    const top = segment.top ?? run.height;
    const across = (run.across[0] + run.across[1]) / 2;
    const steps = Math.max(1, Math.ceil((segment.end - segment.start) / 0.25));
    for (let step = 0; step <= steps; step++) {
        const along = segment.start + ((segment.end - segment.start) * step) / steps;
        const ground = context.groundHeight(run.axis === 'x' ? [along, across] : [across, along]);
        if (Math.abs(ground - top) < 2e-3) return true;
    }
    return false;
};

export const buildWallRun = (context: ChunkContext, run: WallRun): void => {
    const [t0, t1] = run.across;
    const box = (material: MaterialKey, segment: WallSegment, bottom: number, top: number, hidden: BoxFace[]) => {
        if (top - bottom < 0.005) return;

        if (run.axis === 'x') context.mesh.box(material, [segment.start, bottom, t0], [segment.end, top, t1], hidden);
        else context.mesh.box(material, [t0, bottom, segment.start], [t1, top, segment.end], hidden);
    };
    const { lower, upper, wainscotHeight } = run.finish;
    for (const segment of wallSegments(run.along, run.openings, run.height, run.bottom)) {
        // A sill shows its top, unless that lies in the floor's plane, as under an opening at floor level; where
        // the ground meets it, it stands a hair proud of the ground so that the two never flicker.
        const sillShows = segment.isSill && Math.abs(segment.top ?? run.height) > 1e-4;
        const lift = sillShows && meetsGround(context, run, segment) ? 0.003 : 0;
        const top = (segment.top ?? run.height) + lift;
        const hidden: BoxFace[] = [
            ...(sillShows ? [] : ['top' as const]),
            ...(segment.isHeader ? [] : ['bottom' as const]),
        ];
        if (segment.bottom < wainscotHeight) {
            box(lower, segment, segment.bottom, Math.min(wainscotHeight, top), [
                ...hidden,
                ...(top > wainscotHeight ? ['top' as const] : []),
            ]);
            box(upper, segment, wainscotHeight, top, [...hidden, 'bottom']);
        } else {
            box(upper, segment, segment.bottom, top, hidden);
        }
        if (segment.arch) buildArch(context, run, segment.arch, segment.arch.crown > wainscotHeight ? upper : lower);
        if (segment.isHeader) continue;

        const rect =
            run.axis === 'x'
                ? { x0: segment.start, z0: t0, x1: segment.end, z1: t1 }
                : { x0: t0, z0: segment.start, x1: t1, z1: segment.end };
        if (segment.isSill) context.addBoxCollider(rect, { top: top - 0.02 });
        else context.addWallCollider(rect);
    }
};

const zoneFinish = (context: ChunkContext): WallFinish => ({
    lower: context.info.zone.materials.wallLower,
    upper: context.info.zone.materials.wallUpper,
    wainscotHeight: context.info.zone.wainscotHeight,
});

/** A free-standing wall inside the chunk, finished like the zone's walls unless told otherwise. */
export const buildInteriorWall = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    options: {
        openings?: WallOpening[];
        thickness?: number;
        height?: number;
        finish?: WallFinish;
        bottom?: number;
    } = {},
): void => {
    const half = (options.thickness ?? 0.14) / 2;
    const axis: Axis = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? 'x' : 'z';
    const [alongIndex, acrossIndex] = axis === 'x' ? [0, 1] : [1, 0];
    buildWallRun(context, {
        axis,
        along: [Math.min(from[alongIndex], to[alongIndex]), Math.max(from[alongIndex], to[alongIndex])],
        across: [from[acrossIndex] - half, from[acrossIndex] + half],
        openings: options.openings ?? [],
        height: options.height ?? context.ceilingHeight,
        finish: options.finish ?? zoneFinish(context),
        ...(options.bottom !== undefined ? { bottom: options.bottom } : {}),
    });
};

/**
 * Each chunk builds its half of an edge wall, the back face included: where the two rooms stand at
 * different levels, the neighbour's half covers only its own storeys, and the back shows from outdoors.
 */
const edgeRunGeometry: Record<Side, Pick<WallRun, 'axis' | 'across'>> = {
    n: { axis: 'x', across: [0, worldConfig.wallHalfThickness] },
    s: { axis: 'x', across: [worldConfig.chunkSize - worldConfig.wallHalfThickness, worldConfig.chunkSize] },
    w: { axis: 'z', across: [0, worldConfig.wallHalfThickness] },
    e: { axis: 'z', across: [worldConfig.chunkSize - worldConfig.wallHalfThickness, worldConfig.chunkSize] },
};

/** The floor of the opening at `side`, above this chunk's floor plane: 0 unless it climbs to a higher one. */
export const edgeOpeningLevel = (context: EdgeOwner, side: Side): number =>
    context.info.edges[side].shape.kind === 'wall' ? 0 : context.info.edges[side].level;

/**
 * Whether the opening at `side` joins two floors at one level, as both chunks see it: no sill, no
 * landing, nothing for either room to climb.
 */
const isLevelEdge = (context: ChunkContext, side: Side): boolean => {
    const { level, rise } = context.info.edges[side];
    return Math.abs(level) < 0.05 && Math.abs(level - rise) < 0.05;
};

/**
 * How high the opening at `side` reaches above its floor: never above the lower of the two ceilings it
 * joins. A room that climbs to a raised opening lifts its own ceiling to clear it, so only the other
 * room's ceiling counts there.
 */
export const edgeOpeningHeight = (context: EdgeOwner, side: Side): number => {
    const { shape, neighbor, level, rise } = context.info.edges[side];
    const neighborZone = zones[neighbor.zone];
    const neighborLevel = level - rise;
    const neighborCeiling =
        neighborZone.enclosure === 'outdoor' || neighborLevel > 0.05
            ? Number.POSITIVE_INFINITY
            : neighborZone.ceilingHeight - neighborLevel;
    const ownCeiling = context.isOutdoor || level > 0.05 ? Number.POSITIVE_INFINITY : context.ceilingHeight - level;
    const lowerCeiling = Math.min(ownCeiling, neighborCeiling, openingConfig.outdoorOpenHeight);
    switch (shape.kind) {
        case 'wall':
            return 0;
        case 'open':
            return lowerCeiling;
        default:
            return Math.min(openingConfig[shape.kind].height, lowerCeiling - 0.3);
    }
};

/**
 * How tall this chunk's half of the wall on `side` stands, from its floor plane. Outdoors it rises as a
 * façade at least a little above the neighbour's ceiling, or above the top of a neighbouring façade that
 * stands higher, so no roof or hidden wall back ever shows over it. It always clears its opening.
 */
export const edgeWallHeight = (context: EdgeOwner, side: Side): number => {
    const { neighbor, rise, level, shape } = context.info.edges[side];
    const openingTop =
        shape.kind === 'wall' || shape.kind === 'open' ? 0 : level + edgeOpeningHeight(context, side) + 0.3;
    if (!context.isOutdoor) return Math.max(context.ceilingHeight, openingTop);

    const beyond = zones[neighbor.zone];
    const neighborTop =
        beyond.enclosure === 'outdoor'
            ? rise > 0.05
                ? rise + beyond.ceilingHeight
                : 0
            : rise + beyond.ceilingHeight + 0.8;
    return Math.max(context.ceilingHeight, neighborTop, openingTop);
};

/**
 * Where this chunk's half of the wall on `side` stands from: below the lowest open ground along it, so
 * none of the ground's slope shows under the wall, or the floor plane.
 */
export const edgeWallFoot = (context: EdgeOwner, side: Side): number => {
    if (!context.info.ground) return 0;

    let lowest = 0;
    for (let along = 0; along <= context.size + 1e-6; along += 0.5) {
        const [x, , z] = wallFacePoint(side, along, 0, -worldConfig.wallHalfThickness);
        lowest = Math.min(lowest, context.groundHeight([clamp(x, 0, context.size), clamp(z, 0, context.size)]));
    }
    return lowest < -0.01 ? lowest - 0.6 : 0;
};

/** Where the edge wall on `side` stands from: its foot, or lower under an opening sunk below the floor. */
export const edgeWallBottom = (context: EdgeOwner, side: Side): number => {
    const level = edgeOpeningLevel(context, side);
    return Math.min(edgeWallFoot(context, side), level - 0.3 < 0 ? level - 0.3 : 0);
};

/**
 * Where the neighbour's half of the wall on `side` stops, from this chunk's floor plane: at its ceiling for
 * an indoor room, unbounded for open air, whose façade always rises past this chunk's.
 */
const neighborWallTop = (context: ChunkContext, side: Side): number => {
    const { neighbor, rise } = context.info.edges[side];
    const beyond = zones[neighbor.zone];
    return beyond.enclosure === 'outdoor' ? Number.POSITIVE_INFINITY : rise + beyond.ceilingHeight;
};

/**
 * The back of the wall on `side`, from its foot down to the ceiling of an indoor neighbour storeys below,
 * so that from outdoors the gap between that room's roof and this one's floor reads as solid, never as the
 * underside of this room's floor. Only its back: in front of it lies this room's underground.
 */
const buildWallBelowFloor = (context: ChunkContext, side: Side, foot: number): void => {
    const bottom = neighborWallTop(context, side);
    if (bottom > foot - 0.005) return;

    const point = (along: number, height: number) => wallFacePoint(side, along, height, -worldConfig.wallHalfThickness);
    const outward = wallFaceNormal(side).map((value) => -value) as Vec3;
    const { size } = context;
    context.mesh.quad(
        zoneFinish(context).lower,
        [point(0, bottom), point(size, bottom), point(size, foot), point(0, foot)],
        outward,
    );
};

const archConfig = {
    /** Arches spring no lower than this, so nobody walking through meets the curve. */
    lowestSpringing: 2.2,
    smallestRise: 0.3,
} as const;

/**
 * The arched head of the wide opening at `side`, if this zone or the one beyond builds arches. Both
 * chunks work it out alike from their zones, so the two halves of the wall meet. The head rises into the
 * wall above where the ceilings allow, and springs lower where they do not, never below head height.
 */
export const edgeArch = (context: ChunkContext, side: Side): ArchHead | undefined => {
    const { shape, neighbor } = context.info.edges[side];
    if (shape.kind !== 'wide' || !isLevelEdge(context, side)) return undefined;

    const own = context.info.zone;
    const beyond = zones[neighbor.zone];
    if (!own.form?.arches && !beyond.form?.arches) return undefined;

    const height = edgeOpeningHeight(context, side);
    const limit = Math.min(own.ceilingHeight, beyond.ceilingHeight, openingConfig.outdoorOpenHeight);
    const wanted = clamp((shape.end - shape.start) * 0.3, 0.4, 2.6);
    const up = clamp(limit - height - 0.25, 0, wanted);
    const down = clamp(Math.min(wanted - up, height - archConfig.lowestSpringing), 0, wanted);
    if (up + down < archConfig.smallestRise) return undefined;

    return { start: shape.start, end: shape.end, springing: height - down, crown: height + up };
};

/**
 * `point` moved in, where it lies past one, to just inside the face of the chunk's edge wall, so that a haze or a
 * glow spreading towards it stops at the wall rather than showing through it in the room beyond.
 */
export const insideEdgeWalls = (context: ChunkContext, [x, y, z]: Vec3): Vec3 => {
    const inner = worldConfig.wallHalfThickness + 0.02;
    const walled = (side: Side) => context.info.edges[side].shape.kind !== 'open';
    const keep = (value: number, low: Side, high: Side) =>
        Math.min(
            walled(high) ? context.size - inner : Number.POSITIVE_INFINITY,
            Math.max(walled(low) ? inner : Number.NEGATIVE_INFINITY, value),
        );
    return [keep(x, 'w', 'e'), y, keep(z, 'n', 's')];
};

/** How high the opening at `side` reaches at its highest, from the floor plane, its arch's crown included; 0 for a wall. */
export const edgeOpeningTop = (context: ChunkContext, side: Side): number =>
    context.info.edges[side].shape.kind === 'wall'
        ? 0
        : (edgeArch(context, side)?.crown ?? edgeOpeningLevel(context, side) + edgeOpeningHeight(context, side));

/** This chunk's half of the wall on `side`, with its opening and, for doors, a frame. */
export const buildEdgeWall = (context: ChunkContext, side: Side): void => {
    const span = openSpanOf(context.info.edges[side].shape);
    const arch = edgeArch(context, side);
    const level = edgeOpeningLevel(context, side);
    const height = arch?.springing ?? level + edgeOpeningHeight(context, side);
    const foot = edgeWallBottom(context, side);
    buildWallRun(context, {
        ...edgeRunGeometry[side],
        along: [0, worldConfig.chunkSize],
        openings: span
            ? [
                  {
                      start: span[0],
                      end: span[1],
                      height,
                      bottom: level,
                      ...(arch ? { arch: { crown: arch.crown } } : {}),
                  },
              ]
            : [],
        height: edgeWallHeight(context, side),
        bottom: foot,
        finish: zoneFinish(context),
    });
    buildWallBelowFloor(context, side, foot);
    if (span && Math.abs(level) > 0.05) {
        // The floor through the depth of a raised or sunk opening, between the neighbour's floor and the stair.
        const [a, b] = [
            wallFacePoint(side, span[0], 0, -worldConfig.wallHalfThickness),
            wallFacePoint(side, span[1], 0, 0),
        ];
        context.addFloorRegion(
            { x0: Math.min(a[0], b[0]), z0: Math.min(a[2], b[2]), x1: Math.max(a[0], b[0]), z1: Math.max(a[2], b[2]) },
            level,
        );
    }
    if (span && context.info.edges[side].shape.kind === 'door') buildDoorFrame(context, side, span, [level, height]);
    addThreshold(context, side);
};

/** A door's casing inside the opening, and its moulded architrave, plinth blocks and head on the wall face. */
const buildDoorFrame = (context: ChunkContext, side: Side, [start, end]: Vec2, [level, height]: Vec2) => {
    const width = 0.07;
    const piece = (along: Vec2, vertical: Vec2, depth: Vec2, rounding = 0) => {
        const min = wallFacePoint(side, along[0], vertical[0], depth[0]);
        const max = wallFacePoint(side, along[1], vertical[1], depth[1]);
        if (rounding > 0) context.mesh.roundedBox('doorFrame', min, max, rounding);
        else context.mesh.box('doorFrame', min, max);
    };
    const casing: Vec2 = [-worldConfig.wallHalfThickness, 0.012];
    // A hair into the opening, so the casing's faces never share a plane with the wall's reveal and flicker.
    const proud = 0.002;
    piece([start - width, start + proud], [level, height + width], casing);
    piece([end - proud, end + width], [level, height + width], casing);
    piece([start - width, end + width], [height - proud, height + width], casing);
    for (const [a, b] of [
        [start - 0.16, start - 0.02],
        [end + 0.02, end + 0.16],
    ] as Vec2[]) {
        piece([a, b], [level + 0.2, height + 0.14], [0, 0.04], 0.012);
        piece([a - 0.01, b + 0.01], [level, level + 0.22], [0, 0.055], 0.01);
    }
    piece([start - 0.16, end + 0.16], [height + 0.02, height + 0.16], [0, 0.04], 0.012);
    piece([start - 0.2, end + 0.2], [height + 0.16, height + 0.2], [0, 0.065], 0.01);
};
