import type { Mood } from '../types/moods';

/**
 * Sleeping in the dream. Whoever lies down in a bed, or sits so long that they stop looking about, drifts off
 * (`world/Sleeping.ts`). **The first time in a bed, sleep carries them on**: they wake in another, much further along.
 * **In a bed they have slept or woken in before, somebody knocks**, once in a world. Each time they turn over and go back
 * to sleep, the knock is nearer and the room worse, until there is no knock at all, and then the door is open.
 * Opening that door at any step answers it.
 */
/** What a sleep may be made to come to, to try it (`?sleep=`). */
export const sleepTrials = ['carried', 'called'] as const;
export type SleepTrial = (typeof sleepTrials)[number];

export const sleepingConfig = {
    /** Seconds from settling until the lids begin to sink, and until there is no keeping them open: in a bed, in a seat, and called back to sleep. */
    drowsy: {
        lying: { comesOver: 6, asleepBy: 24 },
        sitting: { comesOver: 75, asleepBy: 115 },
        again: { comesOver: 7, asleepBy: 21 },
    },
    /** Someone sitting has not begun to nod until they have looked nowhere else for so many seconds. */
    gazes: 6,
    /** Seconds of dark while they sleep, and seconds the eyes take to open after. */
    dark: 3.2,
    wakes: 2.6,
    /**
     * Sleep carries them on at most `times`, to a room `ahead` this many chunks along the walk and no nearer its end than
     * `short` of it, or that share of a walk too short for so much: the best place to wake in among `tries` rooms.
     */
    carries: { times: 2, ahead: [9, 16] as [number, number], short: [24, 0.25] as [number, number], tries: 7 },
    /** How far off a bed the door that knocks may be, in metres, and how far they walk before it has been left knocking. */
    door: { within: 14, leaves: 17 },
    /** Metres between the edge of the bed and the chairs that have come to stand round it, between one and the next, and from any to the way out. */
    chairs: { from: 0.35, to: 1.8, apart: 0.62, clearOfWay: 0.62 },
    /** After the last sleep, seconds of silence before the bang, and how long the lamps are out after it. */
    silence: 8.5,
    out: 1.6,
    /** What someone who slept through it all walks on with: the most light the lamps give them, and how far the dark leans in. */
    dreads: { lamps: 0.78, dread: 0.22 },
} as const;

/**
 * What they wake to, by how many times they have gone back to sleep. The knock is `level` times as loud as the bedroom's, muffled
 * `away` hertz and over, and comes every so many seconds. The lamps keep so much of their light, `dread` is how far the dark
 * has closed in and the colour gone, and so many `chairs` stand round the bed, turned to it.
 */
export const calls = [
    { level: 0.4, muffled: 520, by: 'knuckles', between: [6, 9], lamps: 1, dread: 0, chairs: 0 },
    { level: 1, muffled: 2600, by: 'knuckles', between: [5, 7], lamps: 0.62, dread: 0.3, chairs: 1 },
    { level: 1.9, muffled: 9000, by: 'fist', between: [3, 4.5], lamps: 0.3, dread: 0.62, chairs: 5 },
] as const satisfies readonly Call[];

export type Call = {
    level: number;
    muffled: number;
    by: 'knuckles' | 'fist';
    between: readonly [number, number];
    lamps: number;
    dread: number;
    chairs: number;
};

/** The mood of a place to someone who slept through it all: an uneasy one stays as it is, and any other turns eerie. */
export const dreadedMood = (mood: Mood): Mood =>
    mood === 'creepy' || mood === 'menacing' ? mood : mood === 'eerie' ? 'creepy' : 'eerie';
