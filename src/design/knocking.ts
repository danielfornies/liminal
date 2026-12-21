import { hashUnit } from '../shared/random';
import type { Dreamer } from '../types/dreamer';

/**
 * Now and then someone knocks on the door of a dead end, as someone knocked on the bedroom door. Open it,
 * and the knocking stops. Walk on, and it lingers: the next dead end is likelier to knock, heard from
 * further off, louder and more often, until the dreamer opens one. Each step of `insistence` is one more
 * knocking door walked past since the last one opened.
 */
export const knockConfig = {
    /** Odds that a dead end's door knocks, by insistence. */
    odds: [0.2, 0.45, 0.7, 1],
    /** How far off the knocking is heard, in metres, by insistence. */
    reach: [16, 22, 28, 34],
    /** How loud each knock is, as a share of the bedroom's, before its distance, by insistence. */
    level: [0.8, 1, 1.2, 1.4],
    /** Seconds between knocks, a range, by insistence. */
    between: [
        [9, 14],
        [7, 11],
        [5, 8],
        [3, 6],
    ] as [number, number][],
    /** Metres past its reach at which a door heard knocking counts as walked past. */
    passedBeyond: 10,
} as const;

/** How many knocking doors in a row the dreamer has walked past, up to the last step of insistence. */
export const insistenceOf = ({ knocks }: Dreamer): number => {
    const last = knocks.findLastIndex(({ answer }) => answer === 'opened');
    return Math.min(knocks.length - 1 - last, knockConfig.odds.length - 1);
};

/**
 * Whether the dead end behind the door on edge `door` knocks, as insistent as `insistence`. Seeded, so the
 * same world walked the same way knocks at the same doors.
 */
export const knocksAt = (seed: number, door: string, insistence: number): boolean =>
    hashUnit(seed, door, 'knock') < knockConfig.odds[insistence];
