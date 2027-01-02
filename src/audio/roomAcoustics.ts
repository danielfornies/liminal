import { footstepOf } from '../materials/footstepSurfaces';
import { columnOf, type SurfaceSums, summedFaces, surfaceConfig } from '../rendering/lightField/surfaces';
import { clamp } from '../shared/math';
import type { FootstepSurface } from '../types/world';

/**
 * How a room answers a sound: the seconds until its echo has died away, a thousandth of what it was; how much sooner the
 * high notes of it die than the low, from 1 where they last as long down to 0; and how many metres a sound goes, on average,
 * from one surface to the next.
 */
export type RoomAcoustics = { seconds: number; brightness: number; reach: number; late?: LateEcho };

/** An echo off something far over a drop, heard on its own: how many seconds after the sound, and how loud. */
export type LateEcho = { seconds: number; level: number };

/** How the megastructure answers from a room that looks out on it: for as long as anything does, and then once more from the far side. */
export const overTheDrop: RoomAcoustics = {
    seconds: 7,
    brightness: 0.35,
    reach: 24,
    late: { seconds: 1.35, level: 0.5 },
};

/** The shares of the low and the high notes that a surface keeps of what falls on it. */
type Absorption = { low: number; high: number };

/** What walls, glass and all else that nobody can stand on keeps. Little is as smooth and hard as it looks. */
const hard: Absorption = { low: 0.03, high: 0.035 };

/** What each kind of ground keeps, as it is known by the steps on it: a carpet swallows the high notes, and boards the low. */
const absorptionOf: Record<FootstepSurface, Absorption> = {
    tile: { low: 0.02, high: 0.025 },
    concrete: hard,
    water: { low: 0.03, high: 0.03 },
    ice: { low: 0.03, high: 0.04 },
    metal: { low: 0.1, high: 0.06 },
    wood: { low: 0.14, high: 0.08 },
    carpet: { low: 0.14, high: 0.5 },
    gravel: { low: 0.3, high: 0.6 },
    mud: { low: 0.2, high: 0.4 },
    grass: { low: 0.2, high: 0.6 },
    sand: { low: 0.3, high: 0.6 },
    snow: { low: 0.5, high: 0.9 },
};

export const acousticsConfig = {
    /** Sabine's constant, in seconds a metre: a room's echo lasts this times its volume over the area that keeps sound. */
    sabine: 0.161,
    /** The share of the high notes the air itself keeps, a metre of the way. */
    air: 0.006,
    /** The most a patch counts for, over its own size: what is carved or cluttered is no larger to a sound than a plain wall. */
    mostPatch: 1.5,
    /** The shortest and the longest an echo lasts. */
    seconds: [0.3, 7],
    /** The least and the most metres from one surface to the next. */
    reach: [1.5, 24],
} as const;

/** Where a column of a room begins and ends: its lowest floor, its highest ceiling if it has one, and its highest wall. */
type Column = { floor: number; ceiling: number; top: number };

/**
 * How a room answers, worked out as Sabine did from how large it is and what it is made of. Each column of it goes from its
 * lowest floor to its highest ceiling. Where it has none, the sound that reaches the sky never comes back.
 */
export const acousticsOf = (surfaces: SurfaceSums): RoomAcoustics => {
    const { sabine, air, mostPatch, seconds, reach } = acousticsConfig;
    const cellArea = surfaceConfig.cell ** 2;
    const columns = new Map<number, Column>();
    const patches = new Map<number, { area: number; low: number; high: number }>();
    for (const face of summedFaces(surfaces)) {
        const { patch, facing, material, area, height } = face;
        const key = columnOf(face);
        const column = columns.get(key) ?? { floor: height, ceiling: Number.NEGATIVE_INFINITY, top: height };
        column.floor = Math.min(column.floor, height);
        column.top = Math.max(column.top, height);
        if (facing === 1) column.ceiling = Math.max(column.ceiling, height);
        columns.set(key, column);

        const ground = footstepOf(material);
        const { low, high } = ground ? absorptionOf[ground] : hard;
        const sum = patches.get(patch) ?? { area: 0, low: 0, high: 0 };
        sum.area += area;
        sum.low += area * low;
        sum.high += area * high;
        patches.set(patch, sum);
    }
    let [area, low, high, volume] = [0, 0, 0, 0];
    for (const patch of patches.values()) {
        const counted = Math.min(1, (cellArea * mostPatch) / patch.area);
        area += patch.area * counted;
        low += patch.low * counted;
        high += patch.high * counted;
    }
    for (const { floor, ceiling, top } of columns.values()) {
        const isRoofed = ceiling > floor;
        volume += cellArea * ((isRoofed ? ceiling : top) - floor);
        if (isRoofed) continue;

        area += cellArea;
        low += cellArea;
        high += cellArea;
    }
    if (volume <= 0) return { seconds: seconds[0], brightness: 1, reach: reach[0] };

    return {
        seconds: clamp((sabine * volume) / low, ...seconds),
        brightness: clamp(low / (high + 4 * air * volume), 0, 1),
        reach: clamp((4 * volume) / area, ...reach),
    };
};
