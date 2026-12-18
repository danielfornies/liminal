import { regionConfig } from '../design/worldConfig';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';

type Cell = { x: number; z: number };

/** The jittered grid cell whose point lies nearest `(x, z)`: a Voronoi cell, in grid coordinates. */
export const nearestCell = (x: number, z: number, cellSize: number, seed: number): Cell => {
    const gridX = Math.floor(x / cellSize);
    const gridZ = Math.floor(z / cellSize);
    let best: Cell = { x: gridX, z: gridZ };
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
            const cell = { x: gridX + dx, z: gridZ + dz };
            const pointX = (cell.x + 0.15 + hashUnit(seed, cell.x, cell.z, 0) * 0.7) * cellSize;
            const pointZ = (cell.z + 0.15 + hashUnit(seed, cell.x, cell.z, 1) * 0.7) * cellSize;
            const distance = Math.hypot(pointX - x, pointZ - z);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = cell;
            }
        }
    }
    return best;
};

/**
 * Which zone a chunk belongs to by the rules alone: the spa around the origin, a band of service corridors,
 * then districts of one theme each, indoor or outdoor, sprinkled with pocket zones.
 */
export const proceduralZone = (seed: number, { x, z }: ChunkCoordinates): ZoneId => {
    const { warp, spaRadius, serviceBandWidth, districts, pockets } = regionConfig;
    const warpX = valueNoise(x * warp.frequency, z * warp.frequency, hash(seed, 'warp'));
    const distance = Math.hypot(x, z) + warpX * warp.amount;
    if (distance < spaRadius) return 'spa';
    if (distance < spaRadius + serviceBandWidth) return 'service';

    const warpZ = valueNoise(x * warp.frequency, z * warp.frequency, hash(seed, 'warp', 'z'));
    const centerX = x + 0.5 + warpX * 1.2;
    const centerZ = z + 0.5 + warpZ * 1.2;
    const district = nearestCell(centerX, centerZ, districts.cellSize, hash(seed, 'district'));
    const outdoorness = valueNoise(
        district.x * districts.cellSize * districts.outdoorFrequency,
        district.z * districts.cellSize * districts.outdoorFrequency,
        hash(seed, 'outdoor'),
    );
    const districtRandom = new SeededRandom(hash(seed, 'district', district.x, district.z));
    if (outdoorness > districts.outdoorThreshold) return districtRandom.weighted(regionConfig.outdoorZones);

    const pocket = nearestCell(centerX, centerZ, pockets.cellSize, hash(seed, 'pocket'));
    const pocketRandom = new SeededRandom(hash(seed, 'pocket', pocket.x, pocket.z));
    if (pocketRandom.chance(pockets.chance)) return pocketRandom.weighted(regionConfig.pocketZones);

    return districtRandom.weighted(regionConfig.indoorZones);
};
