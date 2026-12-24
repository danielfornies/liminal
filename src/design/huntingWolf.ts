import { clamp, smoothstep } from '../shared/math';
import type { WolfStone } from '../types/chunk';
import type { ZoneId } from '../types/world';

/**
 * The wolf that hunts: a stone wolf the player has walked past, which wakes behind their back and comes slowly after
 * them while they look elsewhere. Stared
 * at, it slows, and stops in the middle of a step. Stared at for long enough, it turns back to stone for good. If it
 * reaches them, all goes dark, and when their eyes open it is gone. Played out by `world/WolfHunt.ts`, as one of the
 * uneasy moments of `world/Unease.ts`.
 */
export const wolfConfig = {
    /** Where it hunts, and never past the edge of. */
    zones: ['forest', 'winter'] as readonly ZoneId[],
    /** What the wolves that may wake are cut from. */
    stones: ['honedSlate', 'basalt', 'mossStone'] as readonly WolfStone[],
    /**
     * A wolf sleeps until the player has seen it from within `met` metres and left it out of view, `from` to `to`
     * metres behind. Then it wakes: always the first in a world, and by `chance` those after it, each asked once.
     * None does in the first `settles` seconds of play, nor for `rests` seconds after a hunt.
     */
    wakes: { met: 9, from: 5, to: 20, chance: 0.4, settles: 20, rests: 90 },
    /** Metres within which its growl is heard. */
    heard: 16,
    /**
     * Out of view and further than `near`, it comes on by `arriving` metres a second faster than the player moves, so
     * nobody outruns it for long. From there on, or in view, it stalks: `closing` faster than they walk, never slower
     * than `slowest` nor faster than `fastest`, which is slower than they run.
     */
    near: 8,
    arriving: 0.9,
    closing: 0.3,
    slowest: 0.8,
    fastest: 1.75,
    /**
     * Looking within `middle` radians of it is staring. It slows by `slows` metres a second every second until it
     * stops, and sets off again, gathering speed by `gathers`, once looked away from for `hesitates` seconds.
     */
    middle: 0.36,
    slows: 0.75,
    gathers: 0.7,
    hesitates: 0.5,
    /**
     * Seconds of staring at it, stopped, that turn it to stone, from no further than `holdsWithin` metres: from
     * further off a stare only stops it. Looked away from, it forgets them `forgets` times as fast.
     */
    holds: 5,
    holdsWithin: 7,
    forgets: 0.5,
    /** It leaps at the player from this near, in metres, while it moves. */
    reach: 2,
    /** How near a cabin it comes, in metres, and how long it waits where it can come no further before it gives up. */
    fromRefuge: 2.6,
    patience: 9,
    /** It gives up after `longest` seconds, or once they are `lost` metres off. */
    longest: 120,
    lost: 42,
    /** Turned to stone, it stands until it is out of view and `leaves` metres off. */
    leaves: 24,
    /**
     * It has caught them: seconds for its leap, for their eyes to shut, for the dark, and for their eyes to open
     * again. Its snarl breaks off `silenced` seconds after it leapt.
     */
    caught: { leaps: 0.38, shuts: 0.12, dark: 1.5, opens: 1.8, silenced: 0.95 },
    /** Its eyes: how big they are, the least they look from afar as a share of the distance, their colour and glow. */
    eyes: { radius: 0.0105, least: 0.0011, color: 0xff1c10, glow: 7 },
} as const;

/** Comes on or stands watched, has turned to stone, has caught the player, or has lost them. */
export type HuntState = 'hunting' | 'stone' | 'caught' | 'lost';

export type Hunt = {
    state: HuntState;
    /** Metres a second over the ground. */
    speed: number;
    /** Seconds it has stood stared at, been looked away from, and waited where it can come no further. */
    watchedFor: number;
    unwatchedFor: number;
    waitedFor: number;
    /** Seconds since it set out, or since it caught them. */
    seconds: number;
};

/** What the wolf meets this frame. */
export type HuntMeeting = {
    deltaSeconds: number;
    /** Metres from it to the player. */
    distance: number;
    /** Whether it is anywhere in the player's view, and whether they look straight at it. */
    seen: boolean;
    stared: boolean;
    /** How fast the player moves over the ground, in metres a second. */
    playerSpeed: number;
    /** Whether something it does not cross lies on its way: a rock, the edge of the wild, water, or the ground round a cabin. */
    barred: boolean;
    /** Whether nothing stands between it and the player. */
    reaches: boolean;
    /** How fast this one is, 1 as usual. */
    eagerness: number;
};

export const huntBegun = (): Hunt => ({
    state: 'hunting',
    speed: 0,
    watchedFor: 0,
    unwatchedFor: 0,
    waitedFor: 0,
    seconds: 0,
});

/** How fast it would go, were nobody looking at it. */
const wantedSpeed = ({ distance, seen, playerSpeed, eagerness }: HuntMeeting): number => {
    const { near, arriving, closing, slowest, fastest } = wolfConfig;
    if (!seen && distance > near) return playerSpeed + arriving * eagerness;

    return clamp((playerSpeed + closing) * eagerness, slowest, fastest);
};

/** Moves the hunt on by a frame. */
export const advanceHunt = (before: Hunt, meeting: HuntMeeting): Hunt => {
    const seconds = before.seconds + meeting.deltaSeconds;
    if (before.state !== 'hunting') return { ...before, seconds };

    const { deltaSeconds, distance, seen, stared, barred, reaches } = meeting;
    const { fastest, slows, gathers, hesitates, holds, holdsWithin, forgets, reach, patience, longest, lost } =
        wolfConfig;
    const unwatchedFor = stared ? 0 : before.unwatchedFor + deltaSeconds;
    // Nobody ever sees it hurry.
    const speedBefore = seen ? Math.min(before.speed, fastest) : before.speed;
    const isHeld = stared || (before.speed === 0 && unwatchedFor < hesitates);
    const wanted = isHeld || barred ? 0 : wantedSpeed(meeting);
    const speed = clamp(wanted, speedBefore - slows * deltaSeconds, speedBefore + gathers * deltaSeconds);
    const watchedFor =
        stared && speed === 0 && distance <= holdsWithin
            ? before.watchedFor + deltaSeconds
            : Math.max(0, before.watchedFor - (stared ? 0 : forgets * deltaSeconds));
    const waitedFor = barred ? before.waitedFor + deltaSeconds : 0;
    const hunt = { ...before, speed, watchedFor, unwatchedFor, waitedFor, seconds };
    if (speed > 0 && !barred && reaches && distance <= reach) return { ...hunt, state: 'caught', seconds: 0 };
    if (watchedFor >= holds || waitedFor >= patience || seconds >= longest)
        return { ...hunt, state: 'stone', speed: 0 };
    return distance > lost ? { ...hunt, state: 'lost' } : hunt;
};

/** How brightly its eyes burn, from 0 to 1: they gutter out as it is stared to stone. */
export const eyesOf = ({ state, watchedFor }: Hunt): number =>
    state === 'stone' ? 0 : 1 - 0.85 * (watchedFor / wolfConfig.holds) ** 1.5;

const { leaps, shuts, dark, opens } = wolfConfig.caught;

/** How far open the player's eyes are, `since` seconds after it caught them. */
export const eyelidsAfter = (since: number): number =>
    since < leaps + shuts
        ? 1 - smoothstep(leaps, leaps + shuts, since)
        : smoothstep(leaps + shuts + dark, leaps + shuts + dark + opens, since);

/** Seconds after it caught them when nothing can be seen of it any more, and when it is all over. */
export const goneAfter = leaps + shuts + dark / 2;
export const overAfter = leaps + shuts + dark + opens;
