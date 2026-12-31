import { clamp, lerp, smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { alongAt, homeStreetsAt, journeyPlan, progressAt } from './journey';
import { worldConfig } from './worldConfig';

/**
 * How the dream comes loose as it goes on. It starts plausible, and grows stranger the further the walk
 * goes and the deeper it goes into each stretch of places. Each new stretch begins plausible again, though
 * less so the later it comes. Over that, a slow noise lets whole wings stay ordinary or fray together.
 */
export const strangenessConfig = {
    /** Metres across a wing of strangeness: whole stretches this size stay plausible, or fray, together. */
    wingMeters: 72,
    /** How much of the rise comes from the whole walk, and how much from the way into a stretch. */
    rise: { walk: 0.55, stretch: 0.45 },
    /** How much of the noise shows where nothing has risen yet, and how far the full rise lifts it. */
    calm: 0.25,
    lift: 0.35,
    /** How strange the streets of home are on the way back, from where the walk comes into them to the exit. On the way out they are not at all. */
    homecoming: [0.7, 0.95],
} as const;

/** The slow noise over the world, from 0 to 1, before the walk lifts or calms it. */
const noiseAt = (seed: number, [x, z]: Vec2): number => {
    const { wingMeters } = strangenessConfig;
    return smoothstep(-0.45, 0.55, valueNoise(x / wingMeters, z / wingMeters, hash(seed, 'strangeness')));
};

/** How far the dream has risen at a point in chunk units, from 0 at the bedroom to 1 at the end of the last stretch. */
const riseAt = (seed: number, point: { x: number; z: number }): number => {
    const { walk, stretch } = progressAt(seed, point);
    return clamp(strangenessConfig.rise.walk * walk + strangenessConfig.rise.stretch * stretch, 0, 1);
};

/** How strange a chunk of the streets of home is on the way back. */
const homecomingAt = (seed: number, { x, z }: ChunkCoordinates): number => {
    const { length, homeStreets } = journeyPlan(seed);
    const from = homeStreets?.returnsFrom ?? length;
    const along = alongAt(seed, { x: x + 0.5, z: z + 0.5 });
    return lerp(...strangenessConfig.homecoming, clamp((along - from) / (length - from), 0, 1));
};

/**
 * How strange the world is at a point in world metres, from 0 (plausible) to 1 (fraying). Oddities turn up
 * more often where it is high, and there unrelated places meet with nothing between them.
 */
export const strangenessAt = (seed: number, point: Vec2): number => {
    const size = worldConfig.chunkSize;
    const chunk = { x: Math.floor(point[0] / size), z: Math.floor(point[1] / size) };
    const streets = homeStreetsAt(seed, chunk);
    if (streets === 'leaving') return 0;
    if (streets) return homecomingAt(seed, chunk);

    const rise = riseAt(seed, { x: point[0] / size, z: point[1] / size });
    const { calm, lift } = strangenessConfig;
    return clamp(noiseAt(seed, point) * lerp(calm, 1, rise) + lift * rise * rise, 0, 1);
};

/** Strangeness at a chunk's centre. */
export const chunkStrangeness = (seed: number, { x, z }: ChunkCoordinates): number =>
    strangenessAt(seed, [(x + 0.5) * worldConfig.chunkSize, (z + 0.5) * worldConfig.chunkSize]);

/** How far a wing has frayed, from 0 where the world is only half strange to 1 where it is strangest. */
export const frayingOf = (strangeness: number): number => Math.max(0, (strangeness - 0.5) / 0.5);

/**
 * How readily a room built to be strange comes up, by the strangeness where it would stand: never where
 * the world is plausible, as often as any other room where it frays.
 */
export const surrealRoomOdds = (strangeness: number): number => smoothstep(0.3, 0.75, strangeness);
