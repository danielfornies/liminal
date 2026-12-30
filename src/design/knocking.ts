import { hashUnit } from '../shared/random';
import type { Dreamer } from '../types/dreamer';

/**
 * Now and then someone knocks on the door of a dead end, as someone knocked on the front door. Open it,
 * and the knocking stops. Walk on, and it lingers: the next dead end is likelier to knock, heard from
 * further off, louder and more often, until the dreamer opens one. Each step of `insistence` is one more
 * knocking door walked past since the last one opened.
 *
 * Between dead ends, any shut door near the way may knock too, one at a time and minutes apart, so that nobody walks
 * long without hearing one. Those ask nothing: neither answer to them is remembered. Nor is the first knock of all, at
 * the front door of the house at night, which goes on until it is opened.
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
    /**
     * A door on the way: how near it is when it begins, in metres, so that it can be seen to shake; the share of doors
     * that ever do; and the seconds of walking before the first and between one and the next.
     */
    onTheWay: { near: 11, share: 0.6, first: [45, 90], rest: [110, 220] },
    /**
     * The front door of the house at night: loud enough to wake someone two rooms away, but at `most` this loud up
     * close, where it should not make anyone jump, and in no hurry.
     */
    home: { level: 1.8, most: 0.75, between: [7, 10] },
} as const;

/**
 * How many knocking doors in a row the dreamer has walked past, up to the last step of insistence, which someone who slept
 * through every knock is at whatever else they did (`sleeping.ts`).
 */
export const insistenceOf = ({ knocks, dreads }: Dreamer): number => {
    if (dreads) return knockConfig.odds.length - 1;

    const last = knocks.findLastIndex(({ answer }) => answer === 'opened');
    return Math.min(knocks.length - 1 - last, knockConfig.odds.length - 1);
};

/**
 * Whether the dead end behind the door on edge `door` knocks, as insistent as `insistence`. Seeded, so the
 * same world walked the same way knocks at the same doors.
 */
export const knocksAt = (seed: number, door: string, insistence: number): boolean =>
    hashUnit(seed, door, 'knock') < knockConfig.odds[insistence];

/** Whether the door with key `door`, on the way, is one that may knock when its time comes. */
export const mayKnockOnTheWay = (seed: number, door: string): boolean =>
    hashUnit(seed, door, 'knock on the way') < knockConfig.onTheWay.share;
