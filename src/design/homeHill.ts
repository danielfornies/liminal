import { clamp, floorMod, smoothstep } from '../shared/math';
import { distanceToRect } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { hasHomeStreets, homeHillOf, homeStreetsAt, journeyEditionOf, journeyPlan, middleAt } from './journey';
import { streetPlan } from './streetPlan';
import { bedroomConfig, worldConfig } from './worldConfig';

/**
 * The hill La Florida lies on. The player's house stands near the top of it and the streets go down from there every way, to the
 * avenue and the railway on the flat at its foot, where the streets of home end and everything past them begins. On the way back
 * they begin at its foot, and climb to the front door that the dream ends at. It is laid as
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
    /** On the way back it climbs to the front door over so many rows, a side street across it by as little as `level`. */
    back: { rows: 9, level: 0.1 },
    /** The front door the dream ends at lies no further than this under the highest of those streets. */
    nearTop: 1,
    /** The ground before the front door that is as level as the house: as deep as its patio. */
    level: 4,
    /** Within so far of whatever is not of the streets of home the hill has come down to it. */
    settles: 26,
    /** A house stands on a level of its own, cut into the slope: how far in from the edge of its plot, across the streets, that is. */
    terrace: 4.2,
    /** How far out from the walls of a building that is walked through the ground goes to its floor: to the pavement. */
    forecourt: 4,
    /** A building that would stand no higher than this is on the flat. */
    slight: 0.15,
    /** The avenue, which there is on either side, and the railway, on one of them: on the first rows past the foot, so many chunks from the house. */
    foot: { avenue: 7, railway: 8 },
    /** How many squares across a room its slope is laid out in. */
    cells: 8,
} as const;

/** Whether the streets of home lie on a hill in the world of `seed`. */
export const hasHomeHill = (seed: number): boolean => hasHomeStreets(seed) && !!homeHillOf(journeyEditionOf(seed));

/** Whether they lie on it on the way back as well. */
export const climbsHome = (seed: number): boolean =>
    hasHomeStreets(seed) && homeHillOf(journeyEditionOf(seed)) === 'bothWays';

/** Whether a chunk lies among the streets of home where those lie on the hill. */
export const isOnHomeHill = (seed: number, chunk: ChunkCoordinates): boolean => {
    const streets = hasHomeHill(seed) ? homeStreetsAt(seed, chunk) : undefined;
    return streets === 'leaving' || (streets === 'returning' && climbsHome(seed));
};

/** The middle of the streets of home, on the way out or on the way back. */
export const homeHeart = (seed: number, streets: 'leaving' | 'returning'): ChunkCoordinates => {
    const { length, homeStreets } = journeyPlan(seed);
    const { leavesAt, returnsFrom } = homeStreets ?? { leavesAt: 0, returnsFrom: length };
    const { x, z } = middleAt(seed, streets === 'leaving' ? leavesAt / 2 : (returnsFrom + length) / 2);
    return { x: Math.floor(x), z: Math.floor(z) };
};

/** How far the streets on the way back lie from those they are the same as on the way out, in chunks. */
export const wayBackFrom = (seed: number): ChunkCoordinates => {
    const [out, back] = [homeHeart(seed, 'leaving'), homeHeart(seed, 'returning')];
    // Where they climb to the front door, the walk ends by the street that it began on.
    const x = climbsHome(seed) ? topOf(seed).x - bedroomConfig.house.x : back.x - out.x;
    return { x, z: back.z - out.z };
};

export const isHomeRoom = ({ x, z }: ChunkCoordinates): boolean =>
    [bedroomConfig.chunk, bedroomConfig.house].some((room) => room.x === x && room.z === z);

/** How many chunks out from the house a row of the grid of streets lies, counted across them, on either side of it. */
export const outOnHill = (row: number): number => Math.abs(row + streetPlan.shift.across - bedroomConfig.house.x);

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

/** The chunk at the top of the hill on the way back, where the walk ends. Past it the ground stays as high. */
const topOf = (seed: number): ChunkCoordinates => {
    const { x, z } = middleAt(seed, journeyPlan(seed).length);
    return { x: Math.floor(x), z: Math.floor(z) };
};

const climbs = new WeakMap<object, readonly number[]>();

/** How the hill falls on the way back, row by row from the top of it to where the streets begin: a side street as little as on the way out. */
const climbOf = (seed: number): readonly number[] => {
    const plan = journeyPlan(seed);
    const known = climbs.get(plan.places);
    if (known) return known;

    const { rows, level } = homeHillConfig.back;
    const top = topOf(seed).z - wayBackFrom(seed).z - streetPlan.shift.along;
    const falls = Array.from({ length: rows }, (_, row) =>
        floorMod(top + row, streetPlan.blocks.along) === 0 ? level : 1,
    );
    climbs.set(plan.places, falls);
    return falls;
};

/** How much of the hill there is at a point on the way back. */
const leftOnWayBack = (seed: number, [x, z]: Vec2): number => {
    const { chunkSize: size } = worldConfig;
    const top = topOf(seed);
    const across = Math.max(0, top.x - x / size, x / size - top.x - 1);
    return (
        roundedAfter(homeHillConfig.falls.across, across) * roundedAfter(climbOf(seed), Math.max(0, z / size - top.z))
    );
};

/** How much of it there is at a point on the way out. */
const leftOnWayOut = (point: Vec2): number => {
    const { falls } = homeHillConfig;
    const { across, ahead, behind } = outFromHome(point);
    return (
        roundedAfter(falls.across, across) *
        (ahead ? roundedAfter(falls.ahead, ahead) : 1) *
        (behind ? roundedAfter(falls.behind, behind) : 1)
    );
};

const offsets = [-2, -1, 0, 1, 2].flatMap((x) => [-2, -1, 0, 1, 2].map((z) => ({ x, z })));

/** How high the hill stands at a world point, over the level of what lies at its foot. */
export const homeHillAt = (seed: number, point: Vec2): number => {
    const { high, settles } = homeHillConfig;
    const { chunkSize: size } = worldConfig;
    const [x, z] = point.map((metres) => Math.floor(metres / size));
    const isBack = homeStreetsAt(seed, { x, z }) === 'returning';
    const left = isBack ? leftOnWayBack(seed, point) : leftOnWayOut(point);
    if (left < 1e-4) return 0;

    const off = offsets.reduce((nearest, offset) => {
        const chunk = { x: x + offset.x, z: z + offset.z };
        if (isHomeRoom(chunk) || isOnHomeHill(seed, chunk)) return nearest;

        const [x0, z0] = [chunk.x * size, chunk.z * size];
        return Math.min(nearest, distanceToRect(point, { x0, z0, x1: x0 + size, z1: z0 + size }));
    }, Number.POSITIVE_INFINITY);
    return high * left * smoothstep(0, settles, off);
};
