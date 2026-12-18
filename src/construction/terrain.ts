import { worldConfig } from '../design/worldConfig';
import { smoothstep } from '../shared/math';
import { valueNoise } from '../shared/random';
import type { CornerAmplitudes } from '../types/chunk';
import type { Rect, Vec2 } from '../types/geometry';
import type { Side } from '../types/world';

/** What shapes one chunk's ground. Heights follow world-space noise, so neighbouring chunks meet. */
export type TerrainShape = {
    corners: CornerAmplitudes;
    /** Sides with a wall: the ground settles to the floor plane along them. */
    closedSides: readonly Side[];
    seed: number;
    /** The chunk's corner in world metres. */
    origin: Vec2;
    /** Chunk-local areas kept level with the floor plane, such as around pools and ruins. */
    flatAreas: readonly Rect[];
};

const settleMeters = 3.5;
const flattenMeters = 2.5;

/** Rolling dunes in `[0, 1]`: broad swells with sharper wind-cut crests. */
export const duneNoise = (x: number, z: number, seed: number): number => {
    const swell = 0.5 + 0.5 * valueNoise(x * 0.045, z * 0.045, seed);
    const crest = 1 - Math.abs(valueNoise(x * 0.085 + swell * 0.9, z * 0.11, seed + 1));
    const ripple = 0.5 + 0.5 * valueNoise(x * 0.35, z * 0.35, seed + 2);
    return Math.min(1, 0.55 * swell + 0.4 * crest ** 3 + 0.05 * ripple);
};

const distanceToSide = (side: Side, [x, z]: Vec2): number => {
    const size = worldConfig.chunkSize;
    switch (side) {
        case 'n':
            return z;
        case 's':
            return size - z;
        case 'w':
            return x;
        case 'e':
            return size - x;
    }
};

const distanceOutside = (rect: Rect, [x, z]: Vec2): number =>
    Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));

export const isFlat = (shape: TerrainShape): boolean => shape.corners.every((corner) => corner <= 0);

/** Ground height at a chunk-local point. Never below 0, so anything built on the floor plane only sinks in. */
export const groundHeight = (shape: TerrainShape, point: Vec2): number => {
    if (isFlat(shape)) return 0;

    const size = worldConfig.chunkSize;
    const [x, z] = point;
    const u = smoothstep(0, 1, x / size);
    const v = smoothstep(0, 1, z / size);
    const [a, b, c, d] = shape.corners;
    const amplitude = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    if (amplitude <= 0) return 0;

    const settled = shape.closedSides.reduce(
        (factor, side) => factor * smoothstep(0, settleMeters, distanceToSide(side, point)),
        1,
    );
    const border = Math.min(x, z, size - x, size - z);
    const flattened = shape.flatAreas.reduce(
        (factor, rect) => factor * smoothstep(0, flattenMeters, distanceOutside(rect, point)),
        1,
    );
    const flatness = 1 - (1 - flattened) * smoothstep(0, 2, border);
    const [ox, oz] = shape.origin;
    return amplitude * duneNoise(x + ox, z + oz, shape.seed) * settled * flatness;
};
