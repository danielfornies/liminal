import { clamp } from '../shared/math';
import { rectContains } from '../shared/rect';
import type { ChunkContents } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { Collider } from '../types/world';

/** Where physics finds the chunks around a position. */
export type ChunkSource = {
    around: (position: Vec2, radius?: number) => ChunkContents[];
    chunkAt: (position: Vec2) => ChunkContents | undefined;
};

export type FloorSample = { height: number; water: boolean };

/** How far a circle must move to leave a collider, or `null` when they do not overlap. */
const pushOut = ([x, z]: Vec2, radius: number, collider: Collider): Vec2 | null => {
    if (collider.shape === 'circle') {
        const dx = x - collider.center[0];
        const dz = z - collider.center[1];
        const distance = Math.hypot(dx, dz);
        const overlap = radius + collider.radius - distance;
        if (overlap <= 0) return null;

        return distance > 1e-6 ? [(dx / distance) * overlap, (dz / distance) * overlap] : [overlap, 0];
    }
    const nearestX = clamp(x, collider.x0, collider.x1);
    const nearestZ = clamp(z, collider.z0, collider.z1);
    const dx = x - nearestX;
    const dz = z - nearestZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) return null;
    if (distance > 1e-6) return [(dx / distance) * (radius - distance), (dz / distance) * (radius - distance)];

    const exits: Vec2[] = [
        [collider.x0 - radius - x, 0],
        [collider.x1 + radius - x, 0],
        [0, collider.z0 - radius - z],
        [0, collider.z1 + radius - z],
    ];
    return exits.reduce((best, exit) => (Math.hypot(...exit) < Math.hypot(...best) ? exit : best));
};

/** Collision and floor queries over the loaded chunks. Everything is 2D on the floor plane plus floor height. */
export class WorldPhysics {
    constructor(private readonly chunks: ChunkSource) {}

    /** Moves a circle out of everything it overlaps, in a few relaxation passes. */
    resolveCircle(position: Vec2, radius: number): Vec2 {
        const resolved: Vec2 = [...position];
        const colliders = this.chunks.around(position).flatMap((chunk) => chunk.colliders);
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

    /** The floor under a point; the last region covering it wins, as basins list their steps after them. */
    floorAt(position: Vec2): FloorSample {
        const regions = this.chunks.chunkAt(position)?.floorRegions ?? [];
        const region = regions.findLast((candidate) => rectContains(candidate, position));
        return region ? { height: region.height, water: region.water } : { height: 0, water: false };
    }
}
