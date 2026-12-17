import { worldConfig } from '../../design/worldConfig';
import { expandRect, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';

export type PoolOptions = {
    depth: number;
    copingWidth?: number;
    /** The pool wall that entry steps descend from. */
    stepsFrom?: Side;
    /** Lanes along the pool's long axis; lines are drawn between them. */
    laneCount?: number;
    ladders?: { side: Side; along: number }[];
    underwaterLights?: boolean;
};

const copingTop = 0.03;

/** A point `inward` metres into the pool from its wall at `side`, `along` that wall's axis. */
const poolPoint = (rect: Rect, side: Side, along: number, inward: number): Vec2 => {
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

/** The band from `inward[0]` to `inward[1]` metres off the wall at `side`, spanning `span` along it. */
const bandOffWall = (rect: Rect, side: Side, inward: Vec2, span: Vec2): Rect => {
    const [ax, az] = poolPoint(rect, side, span[0], inward[0]);
    const [bx, bz] = poolPoint(rect, side, span[1], inward[1]);
    return rectOf(ax, az, bx, bz);
};

const wallSpan = (rect: Rect, side: Side): Vec2 =>
    side === 'n' || side === 's' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];

const intoPool: Record<Side, Vec3> = { n: [0, 0, 1], s: [0, 0, -1], w: [1, 0, 0], e: [-1, 0, 0] };

const addCoping = (context: ChunkContext, rect: Rect, width: number) => {
    const outer = expandRect(rect, width);
    for (const strip of subtractRects(outer, [rect])) context.mesh.level('coping', strip, copingTop);
    context.mesh.box('coping', [outer.x0, 0, outer.z0], [outer.x1, copingTop, outer.z1], ['top', 'bottom']);
};

const addBasin = (context: ChunkContext, rect: Rect, depth: number) => {
    for (const side of sides) {
        const [start, end] = wallSpan(rect, side);
        const [ax, az] = poolPoint(rect, side, start, 0);
        const [bx, bz] = poolPoint(rect, side, end, 0);
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            [ax, copingTop, az],
            [bx, copingTop, bz],
            [bx, -depth, bz],
            [ax, -depth, az],
        ];
        context.mesh.quad('poolTile', corners, intoPool[side]);
    }
    context.mesh.level('poolTile', rect, -depth);
    context.mesh.level('water', rect, worldConfig.waterLevel);
    context.addFloorRegion(rect, -depth, true);
};

const addSteps = (context: ChunkContext, rect: Rect, depth: number, side: Side) => {
    const count = Math.max(2, Math.round(depth / 0.3));
    const rise = depth / (count + 1);
    const tread = 0.36;
    const [start, end] = wallSpan(rect, side);
    const middle = (start + end) / 2;
    const half = Math.min(1.3, (end - start) / 2 - 0.3);
    for (let step = 0; step < count; step++) {
        const top = -depth + (step + 1) * rise;
        const band = bandOffWall(rect, side, [0, (count - step) * tread], [middle - half, middle + half]);
        context.mesh.box('poolTile', [band.x0, -depth, band.z0], [band.x1, top, band.z1], ['bottom']);
        context.addFloorRegion(band, top, true);
    }
};

const addLaneLines = (context: ChunkContext, rect: Rect, depth: number, laneCount: number) => {
    const alongX = rect.x1 - rect.x0 >= rect.z1 - rect.z0;
    const [acrossStart, acrossEnd] = alongX ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
    const [alongStart, alongEnd] = alongX ? [rect.x0 + 1.2, rect.x1 - 1.2] : [rect.z0 + 1.2, rect.z1 - 1.2];
    const y = -depth + 0.004;
    const stripe = (a0: number, a1: number, c0: number, c1: number) => {
        const [x0, z0, x1, z1] = alongX ? [a0, c0, a1, c1] : [c0, a0, c1, a1];
        context.mesh.quad(
            'poolLane',
            [
                [x0, y, z0],
                [x1, y, z0],
                [x1, y, z1],
                [x0, y, z1],
            ],
            [0, 1, 0],
        );
    };
    for (let lane = 0; lane < laneCount; lane++) {
        const center = acrossStart + ((lane + 0.5) * (acrossEnd - acrossStart)) / laneCount;
        stripe(alongStart, alongEnd, center - 0.12, center + 0.12);
        stripe(alongStart - 0.12, alongStart + 0.12, center - 0.5, center + 0.5);
        stripe(alongEnd - 0.12, alongEnd + 0.12, center - 0.5, center + 0.5);
    }
};

const addLadder = (context: ChunkContext, rect: Rect, side: Side, along: number) => {
    const radius = 0.022;
    for (const offset of [-0.25, 0.25]) {
        const [ix, iz] = poolPoint(rect, side, along + offset, 0.16);
        const [ox, oz] = poolPoint(rect, side, along + offset, -0.32);
        const top = 0.85;
        context.mesh.tube('chrome', [ix, -1, iz], [ix, top, iz], radius);
        context.mesh.tube('chrome', [ix, top, iz], [ox, top, oz], radius);
        context.mesh.tube('chrome', [ox, copingTop, oz], [ox, top, oz], radius);
        context.mesh.sphere('chrome', [ix, top, iz], radius, 8);
        context.mesh.sphere('chrome', [ox, top, oz], radius, 8);
    }
    for (const height of [-0.75, -0.45, -0.15]) {
        const [ax, az] = poolPoint(rect, side, along - 0.25, 0.16);
        const [bx, bz] = poolPoint(rect, side, along + 0.25, 0.16);
        context.mesh.tube('chrome', [ax, height, az], [bx, height, bz], 0.018);
    }
};

const addUnderwaterLights = (context: ChunkContext, rect: Rect, depth: number) => {
    const height = -Math.min(0.6, depth * 0.45);
    for (const side of sides) {
        const [start, end] = wallSpan(rect, side);
        const count = Math.floor((end - start) / 3);
        for (let light = 1; light <= count; light++) {
            const along = start + ((end - start) * light) / (count + 1);
            const [ax, az] = poolPoint(rect, side, along - 0.13, 0.004);
            const [bx, bz] = poolPoint(rect, side, along + 0.13, 0.004);
            const corners: [Vec3, Vec3, Vec3, Vec3] = [
                [ax, height - 0.13, az],
                [bx, height - 0.13, bz],
                [bx, height + 0.13, bz],
                [ax, height + 0.13, az],
            ];
            context.mesh.quad('poolLight', corners, intoPool[side]);
        }
    }
};

/** A sunken tiled pool with coping, water, optional steps, lane lines, ladders and underwater lights. */
export const addPool = (context: ChunkContext, rect: Rect, options: PoolOptions): void => {
    const copingWidth = options.copingWidth ?? 0.4;
    context.floorHoles.push(expandRect(rect, copingWidth));
    context.placement.reserve(expandRect(rect, copingWidth + 0.3));
    addCoping(context, rect, copingWidth);
    addBasin(context, rect, options.depth);
    if (options.stepsFrom) addSteps(context, rect, options.depth, options.stepsFrom);
    if (options.laneCount) addLaneLines(context, rect, options.depth, options.laneCount);
    for (const ladder of options.ladders ?? []) addLadder(context, rect, ladder.side, ladder.along);
    if (options.underwaterLights ?? true) addUnderwaterLights(context, rect, options.depth);
};
