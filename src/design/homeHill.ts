import { clamp, lerp, smoothstep } from '../shared/math';
import { distanceToRect } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, Swell } from '../types/world';
import { hasHomeStreets, homeStreetsAt, journeyEditionOf, laysHomeHill } from './journey';
import { bedroomConfig, worldConfig } from './worldConfig';

/**
 * The hill La Florida lies on. The player's house stands near the top of it and the streets go down from there every way, to the
 * avenue and the railway on the flat at its foot, where the streets of home end and everything past them begins. It is laid as
 * one long slope over rooms that are all planned on one level (`ChunkInfo.swell`), so nothing else of the plan knows of it.
 * Heights and lengths are in metres, `across` and `along` in chunks from the house, across its streets and along them.
 */
export const homeHillConfig = {
    /** How high the floor of the house stands over the foot of the hill. */
    high: 7.5,
    /**
     * How the hill goes down, chunk by chunk from the house out: across its streets, ahead down them, and behind it. A street is
     * all but level from kerb to kerb, and so is a side street, so the ground between them takes nearly all of the fall.
     */
    falls: {
        across: [0.1, 1, 0.1, 1, 0.1, 1],
        ahead: [1, 1, 0.1, 1, 1, 1, 1, 1, 0.1, 1],
        behind: [1, 0.1, 1, 1],
    },
    /** The ground before the front door that is as level as the house: as deep as its patio. */
    level: 4,
    /** Within so far of whatever is not of the streets of home the hill has come down to it. */
    settles: 26,
    /** A house stands on a level of its own, cut into the slope: how far in from the edge of its plot, across the streets, that is. */
    terrace: 4.2,
    /** The avenue and the railway, each on the first row of its kind past the foot of the hill: so many chunks from the house. */
    foot: { avenue: 7, railway: 8 },
    /** How many squares across a room its slope is laid out in. */
    cells: 8,
} as const;

/** Whether the streets of home lie on a hill in the world of `seed`. */
export const hasHomeHill = (seed: number): boolean => hasHomeStreets(seed) && laysHomeHill(journeyEditionOf(seed));

export const isHomeRoom = ({ x, z }: ChunkCoordinates): boolean =>
    [bedroomConfig.chunk, bedroomConfig.house].some((room) => room.x === x && room.z === z);

/** How high the floor of the player's home stands over the level it is planned on. */
export const homeFloorOf = (seed: number): number => (hasHomeHill(seed) ? homeHillConfig.high : 0);

/** How much of the hill is left `chunks` out from the house by `falls`, from 1 to 0. */
const leftAfter = (falls: readonly number[], chunks: number): number => {
    const whole = falls.reduce((sum, fall) => sum + fall, 0);
    const gone = falls.reduce((sum, fall, index) => sum + fall * clamp(chunks - index, 0, 1), 0);
    return 1 - gone / whole;
};

/** The same with its corners rounded off, over half a street, but for where it begins and ends, or it would reach into what is level. */
const roundedAfter = (falls: readonly number[], chunks: number): number => {
    const reach = Math.max(0, Math.min(0.25, chunks, falls.length - chunks));
    return [-1, -0.5, 0, 0.5, 1].reduce((sum, share) => sum + leftAfter(falls, chunks + share * reach), 0) / 5;
};

/** How far a point lies outside the house, across the streets and along them, in chunks. */
const outFromHome = ([x, z]: Vec2): { across: number; ahead: number; behind: number } => {
    const { chunkSize: size } = worldConfig;
    const { level } = homeHillConfig;
    const beyond = (metres: number) => Math.max(0, metres) / size;
    return {
        // The street before the house begins past its patio. What is left of its room takes the little it falls.
        across: x < 0 ? (-x < size ? beyond(-x - level) * (size / (size - level)) : -x / size) : beyond(x - size),
        ahead: beyond(bedroomConfig.house.z * size - z),
        behind: beyond(z - size),
    };
};

const offsets = [-2, -1, 0, 1, 2].flatMap((x) => [-2, -1, 0, 1, 2].map((z) => ({ x, z })));

/** How high the hill stands at a world point, over the level of what lies at its foot. */
export const homeHillAt = (seed: number, point: Vec2): number => {
    const { high, falls, settles } = homeHillConfig;
    const { chunkSize: size } = worldConfig;
    const { across, ahead, behind } = outFromHome(point);
    const left =
        roundedAfter(falls.across, across) *
        (ahead ? roundedAfter(falls.ahead, ahead) : 1) *
        (behind ? roundedAfter(falls.behind, behind) : 1);
    if (left < 1e-4) return 0;

    const [x, z] = point.map((metres) => Math.floor(metres / size));
    const off = offsets.reduce((nearest, offset) => {
        const chunk = { x: x + offset.x, z: z + offset.z };
        if (isHomeRoom(chunk) || homeStreetsAt(seed, chunk) === 'leaving') return nearest;

        const [x0, z0] = [chunk.x * size, chunk.z * size];
        return Math.min(nearest, distanceToRect(point, { x0, z0, x1: x0 + size, z1: z0 + size }));
    }, Number.POSITIVE_INFINITY);
    return high * left * smoothstep(0, settles, off);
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

    const { chunkSize: size } = worldConfig;
    const { cells, terrace } = homeHillConfig;
    const cell = size / cells;
    const middle = homeHillAt(seed, [(x + 0.5) * size, (z + 0.5) * size]);
    const heights = Array.from({ length: (cells + 1) ** 2 }, (_, index) => {
        const at: Vec2 = [(index % (cells + 1)) * cell, Math.floor(index / (cells + 1)) * cell];
        const height = homeHillAt(seed, [x * size + at[0], z * size + at[1]]);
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
