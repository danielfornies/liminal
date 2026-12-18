import { worldConfig } from '../design/worldConfig';
import { clamp } from '../shared/math';
import { rectContains } from '../shared/rect';
import type { ChunkContents } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { Collider, FloorRegion } from '../types/world';

/** Where physics finds the chunks around a position. */
export type ChunkSource = {
    around: (position: Vec2, radius?: number) => ChunkContents[];
    chunkAt: (position: Vec2) => ChunkContents | undefined;
    /** What moves near a position, such as door leaves, as it stands this moment. */
    moving?: (position: Vec2) => Collider[];
};

export type FloorSample = { height: number; water: boolean };

/** The point of segment `a`–`b` nearest to `p`. */
export const closestOnSegment = ([x, z]: Vec2, a: Vec2, b: Vec2): Vec2 => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq > 1e-12 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / lengthSq, 0, 1) : 0;
    return [a[0] + dx * t, a[1] + dz * t];
};

/** Even-odd test: whether `p` lies inside the outline. */
export const pointInPolygon = ([x, z]: Vec2, points: readonly Vec2[]): boolean => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, zi] = points[i];
        const [xj, zj] = points[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
};

const awayFrom = ([x, z]: Vec2, [cx, cz]: Vec2, overlap: number): Vec2 | null => {
    if (overlap <= 0) return null;

    const dx = x - cx;
    const dz = z - cz;
    const distance = Math.hypot(dx, dz);
    return distance > 1e-6 ? [(dx / distance) * overlap, (dz / distance) * overlap] : [overlap, 0];
};

const pushOutOfBox = ([x, z]: Vec2, radius: number, box: Collider & { shape: 'box' }): Vec2 | null => {
    const nearestX = clamp(x, box.x0, box.x1);
    const nearestZ = clamp(z, box.z0, box.z1);
    const distance = Math.hypot(x - nearestX, z - nearestZ);
    if (distance >= radius) return null;
    if (distance > 1e-6) return awayFrom([x, z], [nearestX, nearestZ], radius - distance);

    const exits: Vec2[] = [
        [box.x0 - radius - x, 0],
        [box.x1 + radius - x, 0],
        [0, box.z0 - radius - z],
        [0, box.z1 + radius - z],
    ];
    return exits.reduce((best, exit) => (Math.hypot(...exit) < Math.hypot(...best) ? exit : best));
};

const pushOutOfPolygon = (point: Vec2, radius: number, points: readonly Vec2[]): Vec2 | null => {
    let nearest: Vec2 = points[0];
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < points.length; i++) {
        const candidate = closestOnSegment(point, points[i], points[(i + 1) % points.length]);
        const distance = Math.hypot(point[0] - candidate[0], point[1] - candidate[1]);
        if (distance < nearestDistance) {
            nearest = candidate;
            nearestDistance = distance;
        }
    }
    if (!pointInPolygon(point, points)) return awayFrom(point, nearest, radius - nearestDistance);

    const outward = awayFrom(nearest, point, 1) ?? [1, 0];
    const reach = nearestDistance + radius;
    return [outward[0] * reach, outward[1] * reach];
};

/** How far a circle must move to leave a collider, or `null` when they do not overlap. */
export const pushOut = (point: Vec2, radius: number, collider: Collider): Vec2 | null => {
    switch (collider.shape) {
        case 'circle': {
            const distance = Math.hypot(point[0] - collider.center[0], point[1] - collider.center[1]);
            return awayFrom(point, collider.center, radius + collider.radius - distance);
        }
        case 'segment': {
            const nearest = closestOnSegment(point, collider.from, collider.to);
            const distance = Math.hypot(point[0] - nearest[0], point[1] - nearest[1]);
            return awayFrom(point, nearest, radius + collider.radius - distance);
        }
        case 'polygon':
            return pushOutOfPolygon(point, radius, collider.points);
        default:
            return pushOutOfBox(point, radius, collider);
    }
};

/**
 * Whether a collider stops a body whose feet are at `feet`: its span must overlap the body above the
 * height the body steps over. Without a height every collider counts.
 */
export const blocksBodyAt = (collider: Collider, feet?: number): boolean =>
    feet === undefined ||
    ((collider.bottom ?? Number.NEGATIVE_INFINITY) < feet + worldConfig.bodyHeight &&
        (collider.top ?? Number.POSITIVE_INFINITY) > feet + worldConfig.maximumStep);

export const regionContains = (region: FloorRegion, point: Vec2): boolean =>
    rectContains(region, point) && (!region.polygon || pointInPolygon(point, region.polygon));

export const regionHeight = (region: FloorRegion, [x, z]: Vec2): number =>
    region.plane ? region.plane[0] + region.plane[1] * x + region.plane[2] * z : region.height;

/**
 * Which of the regions over a point a body with feet at `feet` stands on: the highest it can step onto,
 * so a bridge carries whoever walks onto it while the floor far below carries whoever walks under it.
 * When every region is out of reach the bare `ground` carries them if it is within a step, as under a
 * gallery or a floating stair; otherwise, or without a height, the last region wins, as a basin lists
 * its steps after it. `undefined` when no region covers the point, or the ground wins.
 */
export const chooseFloorRegion = (
    regions: readonly FloorRegion[],
    point: Vec2,
    feet?: number,
    ground?: number,
): FloorRegion | undefined => {
    let last: FloorRegion | undefined;
    let best: FloorRegion | undefined;
    let bestHeight = Number.NEGATIVE_INFINITY;
    for (const region of regions) {
        if (!regionContains(region, point)) continue;

        last = region;
        if (feet === undefined) continue;
        const height = regionHeight(region, point);
        if (height <= feet + worldConfig.maximumStep + 1e-6 && height >= bestHeight) {
            best = region;
            bestHeight = height;
        }
    }
    if (best) return best;
    if (feet !== undefined && ground !== undefined && ground <= feet + worldConfig.maximumStep + 1e-6) return undefined;
    return last;
};

/**
 * Collision and floor queries over the loaded chunks: 2D on the floor plane, with heights for floors and
 * colliders, so levels can pass over one another.
 */
export class WorldPhysics {
    constructor(private readonly chunks: ChunkSource) {}

    /** Moves a circle out of everything it overlaps at the height of `feet`, in a few relaxation passes. */
    resolveCircle(position: Vec2, radius: number, feet?: number): Vec2 {
        const resolved: Vec2 = [...position];
        const colliders = [
            ...this.chunks.around(position).flatMap((chunk) => chunk.colliders),
            ...(this.chunks.moving?.(position) ?? []),
        ].filter((collider) => blocksBodyAt(collider, feet));
        for (let pass = 0; pass < 3; pass++) {
            for (const collider of colliders) {
                const push = pushOut(resolved, radius, collider);
                if (!push) continue;

                resolved[0] += push[0];
                resolved[1] += push[1];
            }
        }
        return resolved;
    }

    /** The floor under a point for a body with feet at `feet` (see {@link chooseFloorRegion}), or the open ground. */
    floorAt(position: Vec2, feet?: number): FloorSample {
        const chunk = this.chunks.chunkAt(position);
        const ground = chunk?.ground(position) ?? 0;
        const region = chunk && chooseFloorRegion(chunk.floorRegions, position, feet, ground);
        if (region) return { height: regionHeight(region, position), water: region.water };

        return { height: ground, water: false };
    }
}
