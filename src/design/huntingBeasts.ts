import { clamp, lerp, smoothstep } from '../shared/math';
import type { Beast, BeastCut, BeastStone, WolfBreed, WolfStone } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { Mood } from '../types/moods';
import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { type Quake, stillGround } from './quake';
import { wolfBreedIn, wolfBreeds } from './wolfBreeds';
import { worldConfig } from './worldConfig';

/**
 * How a beast springs at someone, in seconds: it `gathers` itself where it is, `flies` at their face, and bears them down
 * and stands `over` them, before its jaws shut on them and their eyes with it.
 */
export type Spring = { gathers: number; flies: number; over: number };

/** What sets one beast that hunts apart from another. */
type BeastKind = {
    /** Where it hunts, and never past the edge of. */
    zones: readonly ZoneId[];
    /** What it is cut from. */
    stones: readonly BeastStone[];
    /** Its body as it finds its way: how wide, how tall, and how far its legs stand ahead of and behind its middle. */
    body: { radius: number; height: number; long: number };
    /** How much the floor may rise or fall over a stride of 0.4 m for it to go on: the goat takes stairs. */
    climbs: number;
    /** How high it carries its head. */
    head: number;
    /**
     * Where its leap ends: this far short of the player, its jaws before their eyes. One that `springs` has its head
     * there however tall they are, and any other carries it `height` over its own feet.
     */
    leap: { stops: number } & ({ height: number } | { springs: Spring });
    /** How bright its eyes burn. */
    glow: number;
    /**
     * It goes on all fours until it is `within` metres of the player, and from there on its hind legs, its head at
     * `head` and its horn at `height`. It takes `seconds` to rear up, and never does where something hangs lower than
     * that, nor in the rooms `under` a roof of rock too low for it.
     */
    rears?: { within: number; seconds: number; head: number; height: number; under: readonly ArchetypeId[] };
    /**
     * Where a roof hangs lower than `under` over its way, it goes down on its belly, in `seconds` and from `ahead`
     * metres off, and crawls through at `pace` with its head at `head`. It keeps `aside` metres of room to either side
     * of it where there is that much, so that it stays off the walls.
     */
    crawls?: { under: number; seconds: number; ahead: number; pace: number; head: number; aside: number };
    /**
     * It comes on at this many metres a second whatever the player does: no stare stops it, and it finds its own way,
     * through shut doors too.
     */
    pace?: number;
    /**
     * It sleeps where it stands or lies until the player has seen it from within `seen` metres, come within `passed` of
     * it and left it out of view, `from` to `to` metres behind. With a `level`, only someone on its own floor, no more
     * than that many metres higher or lower, passes it or wakes it. Without any of this it sets out from far off
     * (`stalkConfig`).
     */
    wakes?: { seen: number; passed: number; from: number; to: number; level?: number };
    /**
     * It lies on the ground until it wakes, and takes `rises` seconds to get up. After `lasts` seconds on its feet it
     * breaks down where it is, in `falls` seconds, and lies there. It turns only by `turns` radians a second.
     */
    wrecked?: { rises: number; lasts: number; falls: number; turns: number };
    /**
     * Its motor catches every `every` seconds or so, and it is thrown forward at `pace` for `seconds`, gathering speed
     * by `gathers` metres a second every second: enough to reach someone who lingers, not someone who walks on.
     */
    catches?: { every: Vec2; seconds: number; pace: number; gathers: number };
    /**
     * It is no good on stairs, up or down: it goes at `pace` there, and thrown forward onto them it loses its speed by
     * `slows` metres a second every second. Every `every` seconds on them it misses its footing, goes down onto its knees
     * in `falls` seconds and has to get up again. It treats ground as stairs from the second of `slopes` on, in radians,
     * and as level up to the first.
     */
    stumbles?: { pace: number; slows: number; every: Vec2; falls: number; slopes: Vec2 };
    /**
     * Others of its kind that the player has passed get up too once it is after them: up to `most` of them, one every
     * `every` seconds. Each keeps `apart` metres behind the one before it.
     */
    joined?: { most: number; every: Vec2; apart: number };
};

export const beasts: Record<Beast, BeastKind> = {
    wolf: {
        zones: ['forest', 'winter'],
        stones: ['honedSlate', 'basalt', 'mossStone'],
        // Each breed has its own (`bodyOf`).
        body: wolfBreeds.watchful.body,
        climbs: 0.3,
        head: wolfBreeds.watchful.head,
        leap: { stops: 1.18, springs: { gathers: 0.36, flies: 0.3, over: 0.5 } },
        glow: 1,
        wakes: { seen: 9, passed: 9, from: 5, to: 20 },
    },
    goat: {
        zones: ['hell'],
        stones: ['hellStatue'],
        body: { radius: 0.3, height: worldConfig.crouch.bodyHeight, long: 0.36 },
        climbs: 0.45,
        head: 1,
        leap: { stops: 1.4, height: 1.66 },
        glow: 1,
        rears: { within: 5.5, seconds: 1.5, head: 1.95, height: 2.5, under: ['hotSqueeze', 'hellWarren'] },
        // Someone crouched goes at 0.7 m/s, and is no more caught up with in a tunnel than someone who walks elsewhere.
        crawls: { under: 1.5, seconds: 0.9, ahead: 2.4, pace: 0.55, head: 0.6, aside: 0.45 },
        // A walk is 1.45 m/s: only someone who stops, or has to turn back, is caught.
        pace: 1.15,
    },
    wreck: {
        zones: ['works', 'gasworks'],
        stones: ['robotEnamel', 'machineGreen', 'rustDeep'],
        body: { radius: 0.34, height: 1.75, long: 0.16 },
        climbs: 0.45,
        head: 1.45,
        leap: { stops: 1.1, height: 1.5 },
        glow: 5,
        // They have walked right by it, and are well on their way.
        wakes: { seen: 9, passed: 4.5, from: 9, to: 20, level: 1.2 },
        // Slower than the goat: it is walked away from with ease, but not for good.
        pace: 0.95,
        wrecked: { rises: 4.2, lasts: 150, falls: 1.3, turns: 0.95 },
        catches: { every: [8, 15], seconds: 1.3, pace: 2.5, gathers: 4 },
        stumbles: { pace: 0.45, slows: 6, every: [2.5, 5], falls: 0.45, slopes: [0.12, 0.3] },
        joined: { most: 2, every: [9, 16], apart: 1.3 },
    },
};

const kinds = Object.keys(beasts) as Beast[];

/** Whether `beast` wakes from nothing that stands or lies about, but sets out from far off. */
export const isFromAfar = (beast: Beast): boolean => !beasts[beast].wakes;

/** How many beasts are after the player at once, at most. */
export const packSize = 1 + Math.max(...kinds.map((beast) => beasts[beast].joined?.most ?? 0));

/** Which beast is cut from `stone`. */
export const beastOf = (stone: BeastStone): Beast =>
    kinds.find((beast) => beasts[beast].stones.includes(stone)) ?? 'wolf';

const isWolfStone = (stone: BeastStone): stone is WolfStone => beastOf(stone) === 'wolf';

/** How a beast of `material` that wakes from its place in `zone`, in such a `mood`, is cut, if it is one. */
export const wakingCut = (material: string, zone: ZoneId, mood?: Mood): BeastCut | undefined => {
    const stone = kinds
        .filter((beast) => !isFromAfar(beast) && beasts[beast].zones.includes(zone))
        .flatMap((beast) => beasts[beast].stones)
        .find((each) => each === material);
    if (!stone) return undefined;

    return isWolfStone(stone) ? { stone, breed: wolfBreedIn(mood) } : { stone };
};

/** The body of a beast of `kind` as it finds its way, a wolf's as its `breed` has it, and how high it carries its head. */
export const bodyOf = (kind: Beast, breed?: WolfBreed): Pick<BeastKind, 'body' | 'head'> =>
    breed ? wolfBreeds[breed] : beasts[kind];

/**
 * The beasts that hunt: a wolf of stone in the wild, and a goat in hell. A wolf the player has walked past wakes behind
 * their back and comes slowly after them while they look elsewhere. Stared at, it slows, and stops in the middle of a
 * step. Stared at for long enough, it turns back to stone for good. The goat comes from far off, and nothing stops it
 * (`stalkConfig`). A machine that lay wrecked in the works gets up behind them, and lurches after them until it breaks
 * down again, others getting up to follow it. Whichever reaches them, all goes dark, and it drags them off (`dragConfig`). Played out by
 * `world/BeastHunt.ts`, as one of the uneasy moments of `world/Unease.ts`.
 */
export const huntConfig = {
    /**
     * Once the player has walked past one (`BeastKind.wakes`) it wakes: always the first of its kind in a world, and by
     * `chance` those after it, each asked once. None does in the first `settles` seconds of play, nor for `rests` seconds
     * after a hunt.
     */
    wakes: { chance: 0.4, settles: 20, rests: 90 },
    /** Metres within which its growl is heard. */
    heard: 16,
    /**
     * Out of view and further than `near`, it comes on by `arriving` metres a second faster than the player moves, so
     * nobody outruns it for long. From there on, or in view, it stalks: `closing` faster than they go, never slower
     * than `slowest` nor faster than `fastest`. Out of view behind someone who runs it goes up to `chasing`, which is
     * faster than they jog and slower than they sprint.
     */
    near: 8,
    arriving: 0.9,
    closing: 0.3,
    slowest: 0.8,
    fastest: 1.75,
    chasing: 2.5,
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
    /** It leaps at the player from this near, in metres, while it moves, and the further the larger it is. */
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
     * It has caught them: seconds for its leap, unless it springs (`BeastKind.leap`), for their eyes to shut, for the
     * dark, and for their eyes to open again. The thud of it on them comes `lands` seconds after it leapt, unless it springs, and its snarl
     * breaks off `silenced` seconds after their eyes have shut.
     */
    caught: { leaps: 0.38, lands: 0.24, shuts: 0.12, dark: 1.5, opens: 1.8, silenced: 0.45 },
    /**
     * What a spring does to whoever it lands on. As it `gathers` itself they are turned to face it, by the share `turns` a
     * second. As it lands their eyes go down by the share `down` of their height within `falls` seconds, and their head is
     * thrown over by `rolls` radians and shaken by `shakes` metres, `settles` a second.
     */
    struck: { turns: 9, down: 0.4, falls: 0.24, rolls: 0.2, shakes: 0.05, settles: 5 },
    /**
     * What burns in a wreck burns in `color`. The eyes of a wolf (`props/wolfEyes.ts`) and of the goat (`props/goatEyes.ts`)
     * have a colour for each part, `glow` as bright. From afar half an eye looks no less long than `least` as a share of the
     * distance, though never `most` times as long as it is, or the two would run into one. In a dark that shows nothing
     * else of it they may loom, up to `looming` times as large as that, and as much further apart.
     */
    eyes: {
        color: 0xff0e06,
        looming: 2.4,
        wolf: {
            least: 0.0055,
            most: 2.05,
            parts: {
                heart: { color: 0xff4a0c, glow: 1 },
                embers: { color: 0xff0e06, glow: 0.36 },
                rim: { color: 0xff0e06, glow: 0.1 },
            },
        },
        goat: {
            least: 0.0085,
            most: 1.5,
            parts: {
                thread: { color: 0xff3a08, glow: 1.1 },
                pupil: { color: 0x000000, glow: 0 },
                edge: { color: 0xc07018, glow: 0.35 },
                iris: { color: 0xf2e6b8, glow: 0.75 },
                ball: { color: 0x000000, glow: 0 },
                rim: { color: 0xb01004, glow: 0.35 },
            },
        },
    },
} as const;

/**
 * The goat, far off. Some time after the player comes into hell it sets out from a room several away, always knowing
 * where they are, and walks to them by the shortest way on foot. It is heard long before it is seen. It gives up only
 * where they leave hell. Played out by `world/Stalker.ts` until it is near enough to be seen.
 */
export const stalkConfig = {
    /** Seconds in hell before it sets out, and after it has caught them before it sets out again: ranges to pick from. */
    setsOut: [30, 60] as Vec2,
    rests: [70, 120] as Vec2,
    /** How many rooms off it sets out from, on foot. */
    rooms: [4, 7] as Vec2,
    /** Metres of way within which it keeps its own pace. Further off it `hurries`, in metres a second, so that it is never far behind. */
    near: 48,
    hurries: 2.6,
    /** Metres of way within which its hooves are heard. */
    heard: 70,
    /** How many rooms off it can be out in the world, where they stand built. */
    appears: 3,
    /** Seconds from one scream to the next, and how far off it must be, in metres: close by it only breathes. */
    screams: { every: [20, 42] as Vec2, beyond: 15 },
    /** How long a shut door holds it, and how often it is heard striking it, in seconds. */
    door: { holds: 4, every: 0.95 },
} as const;

/**
 * What it costs to be caught. The player comes round on the floor of a room they had come through, `rooms` back or as
 * many as there are, hurt for `hurts` seconds, in which they soon run out of breath.
 */
export const dragConfig: Record<Beast, { rooms: number; hurts: number }> = {
    wolf: { rooms: 2, hurts: 60 },
    goat: { rooms: 5, hurts: 110 },
    wreck: { rooms: 2, hurts: 60 },
};

/** Comes on or stands watched, is stone or a wreck again, has caught the player, or has lost them. */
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
    /** The pace it keeps whatever they do, for one nothing stops (`BeastKind.pace`), and how long it keeps it up. */
    pace?: number;
    /** How fast it gathers speed, in metres a second every second, where not as usual. */
    gathers?: number;
    /** How fast it loses speed, likewise. */
    slows?: number;
    lasts?: number;
    /** How many times life size it is, 1 as usual: a larger one leaps from further off. */
    size?: number;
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
    const { near, arriving, closing, slowest, fastest, chasing } = huntConfig;
    if (!seen && distance > near) return playerSpeed + arriving * eagerness;

    const after = playerSpeed + closing;
    return clamp(after * eagerness, slowest, seen ? fastest : clamp(after, fastest, chasing));
};

/** Moves the hunt of one that nothing stops on by a frame. It slips away only where nobody sees it go. */
const comeOn = (before: Hunt, meeting: HuntMeeting, pace: number): Hunt => {
    const { deltaSeconds, distance, seen, barred, reaches, lasts = Number.POSITIVE_INFINITY } = meeting;
    const { reach, patience, lost } = huntConfig;
    const { gathers = huntConfig.gathers, slows = huntConfig.slows } = meeting;
    const speed = barred ? 0 : clamp(pace, before.speed - slows * deltaSeconds, before.speed + gathers * deltaSeconds);
    const waitedFor = barred ? before.waitedFor + deltaSeconds : 0;
    const hunt = { ...before, speed, waitedFor, seconds: before.seconds + deltaSeconds };
    if (speed > 0 && reaches && distance <= reach) return { ...hunt, state: 'caught', seconds: 0 };
    if (hunt.seconds >= lasts) return { ...hunt, state: 'stone', speed: 0 };
    return !seen && (distance > lost || waitedFor >= patience) ? { ...hunt, state: 'lost' } : hunt;
};

/** Moves the hunt on by a frame. */
export const advanceHunt = (before: Hunt, meeting: HuntMeeting): Hunt => {
    const seconds = before.seconds + meeting.deltaSeconds;
    if (before.state !== 'hunting') return { ...before, seconds };

    if (meeting.pace) return comeOn(before, meeting, meeting.pace);

    const { deltaSeconds, distance, seen, stared, barred, reaches } = meeting;
    const { fastest, slows, gathers, hesitates, holds, holdsWithin, forgets, patience, longest, lost } = huntConfig;
    const reach = huntConfig.reach * (meeting.size ?? 1);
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

/** What a beast cries at: getting to its feet, standing on them, its motor catching, missing a stair, breaking down. */
export type BeastCry = 'rouses' | 'stands' | 'catches' | 'stumbles' | 'falls';

/** How brightly its eyes burn, from 0 to 1: they gutter out as it is stared to stone. */
export const eyesOf = ({ state, watchedFor }: Hunt): number =>
    state === 'stone' ? 0 : 1 - 0.85 * (watchedFor / huntConfig.holds) ** 1.5;

const { leaps, lands, shuts, dark, opens, silenced } = huntConfig.caught;

/** How a beast of `kind` springs at someone, if it does. */
export const springOf = (kind: Beast): Spring | undefined => {
    const { leap } = beasts[kind];
    return 'springs' in leap ? leap.springs : undefined;
};

/** When all that being caught by a beast of `kind` brings is over, in seconds after it. */
export type CaughtTimes = {
    /** It lands on them. */
    lands: number;
    /** The player's eyes begin to shut, are shut, and begin to open again. */
    shuts: number;
    shut: number;
    opens: number;
    /** Its snarl breaks off. */
    silenced: number;
    /** Nothing can be seen of it any more. */
    gone: number;
    /** It is all over. */
    over: number;
};

export const caughtTimes = (kind: Beast): CaughtTimes => {
    const spring = springOf(kind);
    const shutting = spring ? spring.gathers + spring.flies + spring.over : leaps;
    const shut = shutting + shuts;
    return {
        lands: spring ? spring.gathers + spring.flies : lands,
        shuts: shutting,
        shut,
        opens: shut + dark,
        silenced: shut + silenced,
        gone: shut + dark / 2,
        over: shut + dark + opens,
    };
};

/** How far open the player's eyes are, `since` seconds after one of `kind` caught them. */
export const eyelidsAfter = (kind: Beast, since: number): number => {
    const times = caughtTimes(kind);
    return since < times.shut
        ? 1 - smoothstep(times.shuts, times.shut, since)
        : smoothstep(times.opens, times.over, since);
};

/** How far one that springs, `since` seconds after it caught someone, has thrown their head about, `eyeHeight` metres up. */
export const struckAfter = ({ gathers, flies }: Spring, since: number, eyeHeight: number): Quake => {
    const landed = since - gathers - flies;
    if (landed <= 0) return { ...stillGround, pace: 0 };

    const { down, falls, rolls, shakes, settles } = huntConfig.struck;
    const left = Math.exp(-settles * landed);
    const wave = (hertz: number, phase = 0) => Math.sin(landed * hertz * Math.PI * 2 + phase) * left * shakes;
    return {
        moves: [wave(9.3), wave(11.7) * 0.7 - down * eyeHeight * smoothstep(0, falls, landed), wave(8.1, 1)],
        nods: wave(7.7) * 1.2,
        rolls: rolls * smoothstep(0, falls, landed) * lerp(0.5, 1, left),
        pace: 0,
    };
};
