import { openingConfig, worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import type { MaterialKey } from '../materials/materialCatalog';
import type { Axis, Vec2 } from '../types/geometry';
import type { Side } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf, wallFacePoint } from './edgeFrame';
import type { BoxFace } from './MeshBatcher';

/** A gap in a wall, `start` to `end` metres along it, open from the floor up to `height`. */
export type WallOpening = { start: number; end: number; height: number };

export type WallFinish = { lower: MaterialKey; upper: MaterialKey; wainscotHeight: number };

export type WallRun = {
    axis: Axis;
    /** Extent along the axis. */
    along: Vec2;
    /** Extent across the axis: the wall's thickness. */
    across: Vec2;
    openings: WallOpening[];
    height: number;
    finish: WallFinish;
    /** Faces nobody can see, such as the back of an edge wall. */
    hiddenFaces?: BoxFace[];
};

/** A solid piece of a wall run; headers are the pieces above openings. */
export type WallSegment = { start: number; end: number; bottom: number; isHeader: boolean };

/** Splits a wall into full-height pieces between openings and header pieces above them. */
export const wallSegments = ([from, to]: Vec2, openings: readonly WallOpening[], height: number): WallSegment[] => {
    const segments: WallSegment[] = [];
    let cursor = from;
    for (const opening of [...openings].sort((a, b) => a.start - b.start)) {
        if (opening.start > cursor) segments.push({ start: cursor, end: opening.start, bottom: 0, isHeader: false });
        if (opening.height < height - 0.01) {
            segments.push({
                start: Math.max(cursor, opening.start),
                end: opening.end,
                bottom: opening.height,
                isHeader: true,
            });
        }
        cursor = Math.max(cursor, opening.end);
    }
    if (cursor < to) segments.push({ start: cursor, end: to, bottom: 0, isHeader: false });
    return segments.filter((segment) => segment.end - segment.start > 0.005);
};

export const buildWallRun = (context: ChunkContext, run: WallRun): void => {
    const [t0, t1] = run.across;
    const box = (material: MaterialKey, segment: WallSegment, bottom: number, top: number, hidden: BoxFace[]) => {
        if (top - bottom < 0.005) return;

        if (run.axis === 'x') context.mesh.box(material, [segment.start, bottom, t0], [segment.end, top, t1], hidden);
        else context.mesh.box(material, [t0, bottom, segment.start], [t1, top, segment.end], hidden);
    };
    const { lower, upper, wainscotHeight } = run.finish;
    for (const segment of wallSegments(run.along, run.openings, run.height)) {
        const hidden: BoxFace[] = ['top', ...(run.hiddenFaces ?? []), ...(segment.isHeader ? [] : ['bottom' as const])];
        if (segment.bottom < wainscotHeight) {
            box(lower, segment, segment.bottom, Math.min(wainscotHeight, run.height), [...hidden, 'top']);
            box(upper, segment, wainscotHeight, run.height, [...hidden, 'bottom']);
        } else {
            box(upper, segment, segment.bottom, run.height, hidden);
        }
        if (segment.isHeader) continue;

        context.addBoxCollider(
            run.axis === 'x'
                ? { x0: segment.start, z0: t0, x1: segment.end, z1: t1 }
                : { x0: t0, z0: segment.start, x1: t1, z1: segment.end },
        );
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
    options: { openings?: WallOpening[]; thickness?: number; height?: number; finish?: WallFinish } = {},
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
    });
};

const edgeRunGeometry: Record<Side, Pick<WallRun, 'axis' | 'across' | 'hiddenFaces'>> = {
    n: { axis: 'x', across: [0, worldConfig.wallHalfThickness], hiddenFaces: ['n'] },
    s: {
        axis: 'x',
        across: [worldConfig.chunkSize - worldConfig.wallHalfThickness, worldConfig.chunkSize],
        hiddenFaces: ['s'],
    },
    w: { axis: 'z', across: [0, worldConfig.wallHalfThickness], hiddenFaces: ['w'] },
    e: {
        axis: 'z',
        across: [worldConfig.chunkSize - worldConfig.wallHalfThickness, worldConfig.chunkSize],
        hiddenFaces: ['e'],
    },
};

/** How high the opening at `side` reaches: never above the lower of the two ceilings it joins. */
export const edgeOpeningHeight = (context: ChunkContext, side: Side): number => {
    const { shape, neighbor } = context.info.edges[side];
    const neighborZone = zones[neighbor.zone];
    const neighborCeiling =
        neighborZone.enclosure === 'outdoor' ? Number.POSITIVE_INFINITY : neighborZone.ceilingHeight;
    const ownCeiling = context.isOutdoor ? Number.POSITIVE_INFINITY : context.ceilingHeight;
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
 * How tall this chunk's half of the wall on `side` stands. Outdoors it rises as a façade at least a little
 * above the neighbour's ceiling, so no roof or hidden wall back ever shows over it.
 */
export const edgeWallHeight = (context: ChunkContext, side: Side): number => {
    if (!context.isOutdoor) return context.ceilingHeight;

    const neighbor = zones[context.info.edges[side].neighbor.zone];
    const neighborTop = neighbor.enclosure === 'outdoor' ? 0 : neighbor.ceilingHeight + 0.8;
    return Math.max(context.ceilingHeight, neighborTop);
};

/** This chunk's half of the wall on `side`, with its opening and, for doors, a frame. */
export const buildEdgeWall = (context: ChunkContext, side: Side): void => {
    const span = openSpanOf(context.info.edges[side].shape);
    const height = edgeOpeningHeight(context, side);
    buildWallRun(context, {
        ...edgeRunGeometry[side],
        along: [0, worldConfig.chunkSize],
        openings: span ? [{ start: span[0], end: span[1], height }] : [],
        height: edgeWallHeight(context, side),
        finish: zoneFinish(context),
    });
    if (span && context.info.edges[side].shape.kind === 'door') buildDoorFrame(context, side, span, height);
};

/** A door's casing inside the opening, and its moulded architrave, plinth blocks and head on the wall face. */
const buildDoorFrame = (context: ChunkContext, side: Side, [start, end]: Vec2, height: number) => {
    const width = 0.07;
    const piece = (along: Vec2, vertical: Vec2, depth: Vec2, rounding = 0) => {
        const min = wallFacePoint(side, along[0], vertical[0], depth[0]);
        const max = wallFacePoint(side, along[1], vertical[1], depth[1]);
        if (rounding > 0) context.mesh.roundedBox('doorFrame', min, max, rounding);
        else context.mesh.box('doorFrame', min, max);
    };
    const casing: Vec2 = [-worldConfig.wallHalfThickness, 0.012];
    piece([start - width, start], [0, height + width], casing);
    piece([end, end + width], [0, height + width], casing);
    piece([start - width, end + width], [height, height + width], casing);
    for (const [a, b] of [
        [start - 0.16, start - 0.02],
        [end + 0.02, end + 0.16],
    ] as Vec2[]) {
        piece([a, b], [0.2, height + 0.14], [0, 0.04], 0.012);
        piece([a - 0.01, b + 0.01], [0, 0.22], [0, 0.055], 0.01);
    }
    piece([start - 0.16, end + 0.16], [height + 0.02, height + 0.16], [0, 0.04], 0.012);
    piece([start - 0.2, end + 0.2], [height + 0.16, height + 0.2], [0, 0.065], 0.01);
};
