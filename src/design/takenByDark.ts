import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/slips';
import type { StatueAnswer, StatueMemory } from '../types/statue';
import { afterAnswer, stateFound } from './dreamerStatue';

/**
 * The statue taken by the dark: down a long lit hall someone in stone is caught running towards the dreamer, the lamps
 * dying behind them. Each time all goes black for a blink they are nearer, until the dark has them, two eyes open in
 * it, and it comes on. What it does then is up to the dreamer (`followingDark.ts`). Once in a world, and the first
 * that is seen of the dark. Played out by `world/TakenByDark.ts`.
 */
export const takenConfig = {
    /** Seconds of a world's play before it is due, a range to pick from. Then it takes the first hall that fits. */
    due: [1080, 1320] as [number, number],
    /** The fewest seconds after a world is opened before it comes, however long it has been played. */
    soonest: 20,
    /** Seconds it leaves be after an attempt nobody saw. */
    again: 45,
    /**
     * How far down a hall it is first seen, in metres; how far round from the middle of the view the hall may lie, in
     * radians; how many metres to either side of it nothing may hide; how much light its lamps must throw on it there; and
     * seconds between looks for one.
     */
    hall: {
        from: [11.5, 18] as [number, number],
        aside: [0, 0.14, -0.14, 0.28, -0.28],
        open: 0.8,
        lit: 0.7,
        searchSeconds: 0.12,
    },
    /** Seconds between asking what the player sees of it. */
    lookSeconds: 0.1,
    /** How it is caught each time the light returns, and for how many seconds. */
    stands: [
        { pose: 'fleeing', seconds: 2.1 },
        { pose: 'stumbling', seconds: 1.7 },
        { pose: 'reaching', seconds: 1.5 },
    ] as const satisfies readonly { pose: DreamerPose; seconds: number }[],
    /** What is left of the way between it and the dreamer after a blink, but never less than `nearest` metres. */
    closes: 0.66,
    nearest: 5.2,
    /** A stand waits up to `waits` seconds to be looked at. Come `tooNear` metres from it, and the dark has it at once. */
    waits: 3,
    tooNear: 3.6,
    /** Seconds in which all goes black, stays so, and comes back. Blinks are never less than a stand apart. */
    blink: { shuts: 0.07, black: 0.26, opens: 0.2 },
    /**
     * The dark, in metres: how far behind it the front stands to begin with, how near it keeps while it runs, how far
     * in it is once taken, and how near the front then comes to someone who only looks on, in how many seconds. `pace`
     * is how fast it comes, in metres a second, and `comes` how fast once it has it.
     */
    front: { sets: 9, keeps: 3.4, within: 2.9, nears: 3.2, regards: 2.6, pace: 4.6, comes: 1.1 },
    /** Seconds of walking into the dark, over the usual, before it counts: many are still walking up to it. */
    grace: 0.9,
    /**
     * In the dark it follows: once it has fallen `behind` so many metres, it is nearer the next time they look, or, watched, its
     * eyes shut and open nearer, `rests` seconds after the last time at least, or `unseen` where they look away.
     */
    follows: { behind: 1.6, rests: 1.8, unseen: 0.4, shuts: 0.4 },
    /** Seconds of running from it after which it was run from, even where the dark never caught them. */
    ranFrom: 1.2,
    /**
     * Its eyes in this dark, which must be found in it at a glance: seconds they take to open, and how much larger and
     * brighter they are than in the shadows of a room (`statueConfig.eyes`).
     */
    eyes: { opens: 0.7, larger: 1.9, brighter: 4 },
    /** What is left of the sound of the place while the dark has it. */
    hush: 0.25,
    /** Once saved, how near the dreamer it may stand, and when it goes, as after any coming. */
    saved: { nearest: 1.7 },
} as const;

/** How it stands in the dark, its eyes level, and how once it was saved. */
export const inTheDark: DreamerPose = 'waiting';
export const saved: DreamerPose = 'embracing';

/** Every pose it may be found in, to be carved ahead of time. */
export const takenPoses: readonly DreamerPose[] = [...takenConfig.stands.map(({ pose }) => pose), inTheDark, saved];

/** Whether the dark may yet take it in this world: once, and never after its last meeting. */
export const mayBeTaken = ({ taken, unburdened }: StatueMemory): boolean => !taken && !unburdened;

/** What has become of it in each pose of the scene: once saved, a step of it is already mended. */
export const takenState = (memory: StatueMemory, pose: DreamerPose): DreamerState =>
    stateFound(pose === saved ? afterAnswer(memory, 'rescued', saved) : memory);

/** How the dreamer took it: `faced` the dark and drove it off, was `caught` by it, or `ranFor` seconds from it. */
export const answerToTaken = (how: { faced: boolean; caught: boolean; ranFor: number }): StatueAnswer => {
    if (how.faced) return 'rescued';
    return how.caught || how.ranFor >= takenConfig.ranFrom ? 'fled' : 'left';
};
