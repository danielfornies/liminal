import { lerp, smoothstep } from '../shared/math';
import { distanceToRect } from '../shared/rect';
import type { Rect, Vec2 } from '../types/geometry';
import type { ChunkCoordinates, Swell } from '../types/world';
import { homeHillAt, homeHillConfig } from './homeHill';
import { homeStreetsAt } from './journey';
import { type VillaBuilding, villaBuildingAt } from './villaBuildings';
import { worldConfig } from './worldConfig';

/**
 * The ground of the hill of home (`homeHill.ts`) as it is laid: cut level where something stands on it. A house has its garden
 * to make up the difference. A building that is walked through is all on one level, and the strip between its walls and the
 * pavements round it goes up or down to its doors.
 */

const { chunkSize: size } = worldConfig;

const plotOf = ({ x, z }: ChunkCoordinates): Rect => ({
    x0: x * size,
    z0: z * size,
    x1: (x + 1) * size,
    z1: (z + 1) * size,
});

const isOnHill = (seed: number, chunk: ChunkCoordinates): boolean => homeStreetsAt(seed, chunk) === 'leaving';

/** The building that stands on a plot of the hill, if one does. */
const buildingOn = (seed: number, chunk: ChunkCoordinates): VillaBuilding | undefined =>
    isOnHill(seed, chunk) ? villaBuildingAt(seed, chunk) : undefined;

/** How high the building of a plot stands over the level it is planned on: as high as the hill in the middle of the first of its plots. */
const standsAt = (seed: number, { first }: VillaBuilding): number =>
    homeHillAt(seed, [(first.x + 0.5) * size, (first.z + 0.5) * size]);

/** How high the floor of a room among the streets of home stands over the level it is planned on, where it is that of a building. */
export const buildingFloorOn = (seed: number, chunk: ChunkCoordinates): number => {
    const building = buildingOn(seed, chunk);
    return building ? standsAt(seed, building) : 0;
};

/** How high the ground stands at a world point, which goes to the floor of a building beside it over the `forecourt` before its walls. */
const groundAt = (seed: number, point: Vec2): number => {
    const { forecourt } = homeHillConfig;
    const [x, z] = point.map((metres) => Math.floor(metres / size));
    let height = homeHillAt(seed, point);
    for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
            const plot = { x: x + dx, z: z + dz };
            const building = buildingOn(seed, plot);
            if (!building) continue;

            const off = distanceToRect(point, plotOf(plot));
            if (off < forecourt) height = lerp(standsAt(seed, building), height, off / forecourt);
        }
    return height;
};

const laid = new Map<string, Swell | undefined>();

/**
 * The slope of the hill across a room of the streets of home, in the room's own coordinates; none where it lies level. Where a
 * house stands, `isTerraced`, the middle of its plot is level, and the banks round it make up the difference.
 */
export const homeHillSwell = (
    seed: number,
    { x, z }: ChunkCoordinates,
    { edition, isTerraced }: { edition: number; isTerraced: boolean },
): Swell | undefined => {
    const key = `${seed}/${edition}/${x},${z}/${isTerraced}`;
    if (laid.has(key)) return laid.get(key);

    const { cells, terrace } = homeHillConfig;
    const cell = size / cells;
    const middle = homeHillAt(seed, [(x + 0.5) * size, (z + 0.5) * size]);
    const heights = Array.from({ length: (cells + 1) ** 2 }, (_, index) => {
        const at: Vec2 = [(index % (cells + 1)) * cell, Math.floor(index / (cells + 1)) * cell];
        const height = groundAt(seed, [x * size + at[0], z * size + at[1]]);
        if (!isTerraced) return height;

        const [inX, inZ] = at.map((metres) => Math.min(metres, size - metres));
        return lerp(height, middle, smoothstep(0, terrace, inX) * smoothstep(0, cell, inZ));
    });
    const swell = heights.some((height) => height > 1e-3)
        ? { corner: [0, 0] as Vec2, cell, cells, heights }
        : undefined;
    if (laid.size > 2000) laid.clear();
    laid.set(key, swell);
    return swell;
};
