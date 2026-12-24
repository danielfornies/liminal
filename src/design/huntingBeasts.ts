import { clamp, smoothstep } from '../shared/math';
import type { Beast, BeastStone } from '../types/chunk';
import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';

/** What sets one beast that hunts apart from another. */
type BeastKind = {
    /** Where it hunts, and never past the edge of. */
    zones: readonly ZoneId[];
    /** What those that may wake are cut from. */
    stones: readonly BeastStone[];
    /** Its body as it finds its way: how wide, how tall, and how far its legs stand ahead of and behind its middle. */
    body: { radius: number; height: number; long: number };
    /** How much the floor may rise or fall over a stride of 0.4 m for it to go on: the goat takes stairs. */
    climbs: number;
    /** How high it carries its head. */
    head: number;
    /** Where its leap ends: this far short of the player, its jaws before their eyes, `height` over its own feet. */
    leap: { stops: number; height: number };
    /** How bright its eyes burn. */
    glow: number;
    /**
     * It goes on all fours until it is `within` metres of the player, and from there on its hind legs, its head at
     * `head`. It takes `seconds` to rear up, and never does in the rooms `under` a roof too low for it.
     */
    rears?: { within: number; seconds: number; head: number; under: readonly ArchetypeId[] };
};

export const beasts: Record<Beast, BeastKind> = {
    wolf: {
        zones: ['forest', 'winter'],
        stones: ['honedSlate', 'basalt', 'mossStone'],
        body: { radius: 0.32, height: 0.95, long: 0.42 },
        climbs: 0.3,
        head: 0.6,
        leap: { stops: 1.4, height: 1.3 },
        glow: 7,
    },
    goat: {
        zones: ['hell'],
        stones: ['hellStatue'],
        body: { radius: 0.36, height: 1.4, long: 0.36 },
        climbs: 0.45,
        head: 1,
        leap: { stops: 1.4, height: 1.66 },
        glow: 3,
        rears: { within: 5.5, seconds: 1.5, head: 1.95, under: ['hotSqueeze', 'hellWarren'] },
    },
};

const kinds = Object.keys(beasts) as Beast[];

/** Which beast is cut from `stone`. */
export const beastOf = (stone: BeastStone): Beast =>
    kinds.find((beast) => beasts[beast].stones.includes(stone)) ?? 'wolf';

/** `material` as the stone of a beast that hunts in `zone`, if it is one. */
export const wakingStone = (material: string, zone: ZoneId): BeastStone | undefined =>
    kinds
        .filter((beast) => beasts[beast].zones.includes(zone))
        .flatMap((beast) => beasts[beast].stones)
        .find((stone) => stone === material);

/**
 * The beasts that hunt: a wolf of stone in the wild, and a goat in hell. One the player has walked past wakes behind
 * their back and comes slowly after them while they look elsewhere. Stared at, it slows, and stops in the middle of a
 * step. Stared at for long enough, it turns back to stone for good. If it reaches them, all goes dark, and when their
 * eyes open it is gone. Played out by `world/BeastHunt.ts`, as one of the uneasy moments of `world/Unease.ts`.
 */
export const huntConfig = {
    /**
     * A beast sleeps until the player has seen it from within `met` metres and left it out of view, `from` to `to`
     * metres behind. Then it wakes: always the first of its kind in a world, and by `chance` those after it, each asked once.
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
    /** A wolf's eyes: how big they are, and the least they look from afar as a share of the distance. All eyes burn in `color`. */
    eyes: { radius: 0.0105, least: 0.0011, color: 0xff1c10 },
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

/** What the beast meets this frame. */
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
    const { near, arriving, closing, slowest, fastest } = huntConfig;
    if (!seen && distance > near) return playerSpeed + arriving * eagerness;

    return clamp((playerSpeed + closing) * eagerness, slowest, fastest);
};

/** Moves the hunt on by a frame. */
export const advanceHunt = (before: Hunt, meeting: HuntMeeting): Hunt => {
    const seconds = before.seconds + meeting.deltaSeconds;
    if (before.state !== 'hunting') return { ...before, seconds };

    const { deltaSeconds, distance, seen, stared, barred, reaches } = meeting;
    const { fastest, slows, gathers, hesitates, holds, holdsWithin, forgets, reach, patience, longest, lost } =
        huntConfig;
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
    state === 'stone' ? 0 : 1 - 0.85 * (watchedFor / huntConfig.holds) ** 1.5;

const { leaps, shuts, dark, opens } = huntConfig.caught;

/** How far open the player's eyes are, `since` seconds after it caught them. */
export const eyelidsAfter = (since: number): number =>
    since < leaps + shuts
        ? 1 - smoothstep(leaps, leaps + shuts, since)
        : smoothstep(leaps + shuts + dark, leaps + shuts + dark + opens, since);

/** Seconds after it caught them when nothing can be seen of it any more, and when it is all over. */
export const goneAfter = leaps + shuts + dark / 2;
export const overAfter = leaps + shuts + dark + opens;
