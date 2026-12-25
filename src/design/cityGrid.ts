import { hash, hashUnit } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';

/**
 * The grid the streets of a world are laid out on: streets run one way, a cross street cuts through every few chunks,
 * and between two cross streets lies a block, two chunks deep: a stretch of street, and what stands behind it. Now and
 * then a whole block is opened into a square.
 */
export const cityGridConfig = {
    /** Chunks from one cross street to the next, counting the crossing: each world takes one of these. */
    periods: [3, 4],
    /** The share of blocks opened into a square. */
    squareShare: 0.14,
} as const;

export type CityGrid = { axis: Axis; period: number; offset: number; rowOffset: number };

const modulo = (value: number, divisor: number): number => ((value % divisor) + divisor) % divisor;

export const cityGridOf = (seed: number): CityGrid => {
    const { periods } = cityGridConfig;
    const period = periods[hash(seed, 'streetPeriod') % periods.length];
    return {
        axis: hashUnit(seed, 'streetAxis') < 0.5 ? 'x' : 'z',
        period,
        offset: hash(seed, 'streetOffset') % period,
        rowOffset: hash(seed, 'streetRows') % 2,
    };
};

/** A chunk's place along the streets, and across them. */
export const gridPosition = (grid: CityGrid, { x, z }: ChunkCoordinates): { along: number; across: number } =>
    grid.axis === 'x' ? { along: x, across: z } : { along: z, across: x };

export const onCrossing = (grid: CityGrid, chunk: ChunkCoordinates): boolean =>
    modulo(gridPosition(grid, chunk).along - grid.offset, grid.period) === 0;

/** The block a chunk lies in, by its number along the streets and that of its pair of rows across them. */
const blockOf = (grid: CityGrid, chunk: ChunkCoordinates): { block: number; pair: number } => {
    const { along, across } = gridPosition(grid, chunk);
    return { block: Math.floor((along - grid.offset) / grid.period), pair: Math.floor((across - grid.rowOffset) / 2) };
};

/** The square a chunk lies in, named by its block, or none. */
export const squareOf = (seed: number, grid: CityGrid, chunk: ChunkCoordinates): string | undefined => {
    if (onCrossing(grid, chunk)) return undefined;

    const { block, pair } = blockOf(grid, chunk);
    return hashUnit(seed, 'streetSquare', block, pair) < cityGridConfig.squareShare ? `${block}:${pair}` : undefined;
};

/**
 * The first chunk of the building behind the street that `chunk` lies in, with a street before it, another behind and a
 * cross street at each end. None on a street or a square, or where the block is one of those left as streets back to back.
 */
export const buildingAt = (seed: number, chunk: ChunkCoordinates, share: number): ChunkCoordinates | undefined => {
    const grid = cityGridOf(seed);
    const { across } = gridPosition(grid, chunk);
    const isBehind = modulo(across - grid.rowOffset, 2) === 1;
    if (!isBehind || onCrossing(grid, chunk) || squareOf(seed, grid, chunk)) return undefined;

    const { block, pair } = blockOf(grid, chunk);
    if (hashUnit(seed, 'streetBuilding', block, pair) >= share) return undefined;

    const first = grid.offset + block * grid.period + 1;
    return grid.axis === 'x' ? { x: first, z: across } : { x: across, z: first };
};
