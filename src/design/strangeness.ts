import { smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { worldConfig } from './worldConfig';

/** Metres across a wing of strangeness: whole stretches this size stay plausible, or fray, together. */
export const wingMeters = 72;

/**
 * How strange the world is at a point in world metres, from 0 (plausible) to 1 (fraying), by slow noise.
 * Oddities turn up more often where it is high, and there unrelated places meet with nothing between them.
 */
export const strangenessAt = (seed: number, [x, z]: Vec2): number =>
    smoothstep(-0.45, 0.55, valueNoise(x / wingMeters, z / wingMeters, hash(seed, 'strangeness')));

/** Strangeness at a chunk's centre. */
export const chunkStrangeness = (seed: number, { x, z }: ChunkCoordinates): number =>
    strangenessAt(seed, [(x + 0.5) * worldConfig.chunkSize, (z + 0.5) * worldConfig.chunkSize]);

/** How far a wing has frayed, from 0 where the world is only half strange to 1 where it is strangest. */
export const frayingOf = (strangeness: number): number => Math.max(0, (strangeness - 0.5) / 0.5);
