import { smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import { distanceToRect } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, Swell } from '../types/world';
import { bandPointAt } from './journey';
import { worldConfig } from './worldConfig';

/**
 * The long gentle slopes of the ways over the clouds: two waves along the walk, one over the other, so a way climbs a
 * few metres and comes down again every hundred or so. A way never tilts to one side, since the waves lie square across
 * the walk. Lengths are in metres.
 */
export const skySwellConfig = {
    waves: [
        { height: 1.7, length: 104 },
        { height: 0.8, length: 190 },
    ],
    /** The ways lie level at the foot of the sky and by the hallways of home, and come to their full slopes this far off. */
    settle: 32,
    /** How many squares across a room its slopes are laid out in. */
    cells: 8,
} as const;

/** How many rooms round a room those that lie level may still hold its slopes down. */
export const swellReach = Math.ceil(skySwellConfig.settle / worldConfig.chunkSize);

/** How far the ways are lifted at a point, in world metres, with the rooms `level` lying flat. */
export const swellHeight = (seed: number, [x, z]: Vec2, level: readonly ChunkCoordinates[]): number => {
    const { chunkSize } = worldConfig;
    const { waves, settle } = skySwellConfig;
    const along = bandPointAt(seed, { x: x / chunkSize, z: z / chunkSize }).along * chunkSize;
    const lift = waves.reduce(
        (sum, { height, length }, index) =>
            sum + height * Math.sin(2 * Math.PI * (along / length + hashUnit(seed, 'sky swell', index))),
        0,
    );
    return level.reduce((held, room) => {
        const [x0, z0] = [room.x * chunkSize, room.z * chunkSize];
        const off = distanceToRect([x, z], { x0, z0, x1: x0 + chunkSize, z1: z0 + chunkSize });
        return held * smoothstep(0, settle, off);
    }, lift);
};

/** The slopes of the ways across a room over the clouds, in the room's own coordinates. */
export const layoutSwell = (seed: number, room: ChunkCoordinates, level: readonly ChunkCoordinates[]): Swell => {
    const { chunkSize } = worldConfig;
    const { cells } = skySwellConfig;
    const cell = chunkSize / cells;
    const heights = Array.from({ length: (cells + 1) ** 2 }, (_, index) => {
        const [i, j] = [index % (cells + 1), Math.floor(index / (cells + 1))];
        return swellHeight(seed, [room.x * chunkSize + i * cell, room.z * chunkSize + j * cell], level);
    });
    return { corner: [0, 0], cell, cells, heights };
};
