import { directionTo, distanceBetween } from '../shared/geometry';
import { hash, hashUnit } from '../shared/random';
import type { Vec2 } from '../types/geometry';

/** The row in one room: the line it goes along, in the room's own coordinates, and where its lamps stand there, if any do. */
export type LampRow = { from: Vec2; to: Vec2; lamps: readonly Vec2[] };

/**
 * The row of street lamps from the one way down to a cove across its beach, into the water and on along the bed, to the
 * lock that is the other way out of it. Lengths are in metres.
 */
export const lampsOutConfig = {
    /** How far apart they stand, how far any strays from the row, and how far from the border of a room it keeps. */
    apart: 11,
    strays: 0.7,
    border: 1.2,
    /** How far from its ends the row begins and stops: the lock has lamps of its own. */
    begins: 6,
    stops: 9,
    /** How far to either side of the row nothing stands. */
    clear: 1.6,
} as const;

/** The world points the lamps stand at, from the way down at `from` to the lock at `to`. */
export const lampsOut = (seed: number, from: Vec2, to: Vec2): Vec2[] => {
    const { apart, strays, begins, stops } = lampsOutConfig;
    const long = distanceBetween(from, to);
    const [x, z] = directionTo(from, to);
    const own = hash(seed, Math.round(from[0]), Math.round(from[1]), 'lamps out');
    return Array.from({ length: Math.max(0, Math.floor((long - begins - stops) / apart) + 1) }, (_, index): Vec2 => {
        const [out, aside] = [begins + index * apart, (hashUnit(own, index) * 2 - 1) * strays];
        return [from[0] + x * out - z * aside, from[1] + z * out + x * aside];
    });
};
