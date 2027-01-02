import type { UneasySound } from '../audio/AudioEngine';
import { hashUnit } from '../shared/random';
import type { Mood, MoodTint } from '../types/moods';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { tintedTraits } from './moods';

/**
 * Now and then, something is wrong. Steps keep pace a beat behind yours; the lights stutter and die; the
 * hum drains out of the air and leaves a ringing; breath, close, at one shoulder; a door you passed swings
 * shut; something dark stands at the edge of sight and is gone when you look; the lamps go out one by one behind
 * you, and the dark comes on; and a beast comes after you, a wolf of stone in the forest and the snow, a goat in
 * hell (`huntingBeasts.ts`), and drags you off where it reaches you; and the sea comes back into rooms it had all but
 * left (`floodingConfig` in `draining.ts`). These
 * moments come only where the mood is uneasy (see `design/moods.ts`), some of them only once.
 *
 * `pressure` scales how often they come: a place's zone sets it, its room may raise it, dead ends and the
 * fraying of the world raise it further, and its mood scales it, to nothing in a calm one. Home has none.
 */

/** The kinds of moment, each a little scene played out by `world/Unease.ts`. */
export const uneaseKinds = [
    'follower',
    'brownout',
    'hush',
    'breath',
    'whisper',
    'runner',
    'knock',
    'doorShut',
    'swell',
    'glimpse',
    'dark',
    'flood',
    'wolf',
    'goat',
    'wreck',
] as const;
export type UneaseKind = (typeof uneaseKinds)[number];

export const uneaseConfig = {
    /** Seconds of play before the first moment can come: let the player settle into the walk. */
    settleSeconds: 150,
    /** Seconds after one moment before another may come, a range to pick from. */
    cooldown: [70, 190] as [number, number],
    /** Moments a minute, once free to come, where pressure is 1. */
    perMinute: 0.4,
    /** Pressure by zone; zones left out take `defaultPressure`. */
    zones: {
        spa: 0.35,
        sauna: 0.25,
        service: 0.9,
        nightPools: 1,
        office: 0.65,
        hotel: 0.85,
        palace: 0.6,
        cathedral: 0.9,
        celestial: 0.3,
        meadow: 0.2,
        skyway: 0.25,
        fallenSky: 1.2,
        brutalist: 0.8,
        parking: 1,
        arcade: 0.6,
        club: 1.1,
        school: 0.85,
        gallery: 0.55,
        street: 0.55,
        alley: 0.9,
        oldTown: 0.9,
        flats: 1,
        houses: 0.9,
        megablock: 0.6,
        sewer: 1.3,
        metro: 1.3,
        amberHalls: 0.5,
        field: 0.25,
        downs: 0.15,
        cornfield: 0.6,
        backyards: 0.35,
        cliffTerraces: 0.3,
        courtyard: 0.6,
        desert: 0.2,
        poolrooms: 0.45,
        forest: 1.1,
        sea: 1.2,
        winter: 1.25,
        swamp: 1.35,
        works: 1.3,
        gasworks: 1.2,
        cemetery: 1.3,
        canyon: 0.5,
        cave: 1.3,
        catacombs: 1.5,
        hell: 1.8,
        megastructure: 0.85,
        mainframe: 0.8,
        viaduct: 0.9,
        airport: 0.75,
        mall: 0.95,
        furnitureStore: 0.75,
        fair: 0.95,
        ghostPark: 0.7,
        nightFair: 1,
        fairHall: 1.05,
        japaneseGarden: 0.5,
        winterGarden: 0.9,
        bedroom: 0,
        realBedroom: 0,
        house: 0,
    } satisfies Record<ZoneId, number>,
    /** Rooms that press harder than their zone: close, low, flooded, or fallen in. */
    rooms: {
        floodedCulverts: 3,
        drownedPassage: 3,
        crawlDucts: 3,
        culverts: 3,
        crawlway: 2.5,
        caveCrawlway: 2.5,
        servantsPassages: 2.5,
        wallPassages: 2.5,
        ginnels: 2,
        // What fell in here did not leave it empty.
        fallenCrypt: 2.6,
        rooflessChoir: 2,
        ruinedNave: 1.8,
        burntChapel: 1.8,
    } satisfies RoomOdds as RoomOdds,
    /** How much more a dead end presses. */
    deadEnd: 1.8,
    /** Added to the pressure where the world frays fully. */
    strangeness: 0.8,
    /**
     * Each kind of moment: its relative odds, the moods it plays in, and, for those kept rare, how many times
     * it may play in one world.
     */
    kinds: {
        follower: { weight: 3, moods: ['creepy', 'eerie'] },
        brownout: { weight: 2.2, moods: ['eerie', 'creepy', 'menacing'] },
        hush: { weight: 2, moods: ['eerie'], times: 3 },
        breath: { weight: 1.4, moods: ['creepy'] },
        whisper: { weight: 1, moods: ['eerie', 'creepy'], times: 2 },
        runner: { weight: 1.4, moods: ['menacing', 'eerie'], times: 1 },
        knock: { weight: 1.6, moods: ['creepy', 'eerie', 'menacing'] },
        doorShut: { weight: 1.6, moods: ['creepy', 'eerie'] },
        swell: { weight: 1.8, moods: ['menacing', 'creepy'], times: 1 },
        glimpse: { weight: 1.1, moods: ['creepy', 'eerie'], times: 3 },
        dark: { weight: 1.4, moods: ['menacing', 'creepy', 'eerie'], times: 2 },
        // Only where the sea stands in the rooms, and has room to rise.
        flood: { weight: 2.6, moods: ['eerie', 'creepy', 'menacing'], times: 3 },
        // Never drawn among the others: a wolf or a wreck wakes as the player walks past it, and the goat comes of itself.
        wolf: { weight: 0, moods: [], times: 6 },
        goat: { weight: 0, moods: [] },
        wreck: { weight: 0, moods: [], times: 6 },
    } satisfies Record<UneaseKind, { weight: number; moods: readonly Mood[]; times?: number }> as Record<
        UneaseKind,
        { weight: number; moods: readonly Mood[]; times?: number }
    >,
    /**
     * Some uneasy places hold a spot that sets a moment off as the player walks in: the likelier the harder
     * the place presses (`chance` where pressure is 1), up to `most`. Such a moment may come up to `early`
     * seconds before the rest after the last one is over.
     */
    haunting: { chance: 0.3, most: 0.8, early: 40 },
    /**
     * The dark that follows, under a roof alone (see `followingDark.ts`). Distances are metres behind the player,
     * and speeds metres a second.
     */
    dark: {
        /** Where it sets out from, and where it is gone again. */
        from: 34,
        /** It comes on by `arriving` faster than the player moves until it is `near`, where it can be noticed. */
        near: 11,
        arriving: 2.4,
        /** Someone walking it closes on by `closing`, as far as `follows`, and then keeps pace with. */
        follows: 5,
        closing: 0.6,
        /** How much faster than someone running it runs, as a share of their speed. */
        gaining: 0.19,
        /** It catches them here, and comes no closer than `armsLength` to someone walking into it. */
        caughtAt: 0.4,
        armsLength: 1.5,
        /**
         * Walking more than `facing` radians away from the way they were going, for `faced` seconds, drives it off
         * once it is near, and so does standing still for `patience` seconds. After `longest` it leaves by itself.
         */
        facing: 2.1,
        faced: 0.7,
        patience: 7,
        /** Seconds of standing still that do it before the statue's raised palm. */
        patienceWarned: 3.5,
        longest: 75,
        withdrawing: 7,
        /** Slower than this over the ground is standing still, and how fast it swings round behind a turn. */
        stillSpeed: 0.3,
        turnRate: 1.4,
        /** How far either side of its front the light gives way, on what is lit and for a lamp itself. */
        softness: 2.6,
        lampSoftness: 0.8,
        /** The share of the light left in it. */
        left: 0.006,
        /** How many times it may turn back before it is `near` until that counts as one of its `times`. */
        unnoticed: 3,
        /** Caught: seconds for all to go black, to stay so with only a breath to hear, and for the light to return. */
        closes: 0.5,
        holds: 4.5,
        returns: 3,
        /** How out of breath the player then sounds, at least (see `Stamina`). */
        breathlessness: 0.62,
    },
    /** How the dream reads what a moment made the player do, and what it makes of it (see `reactions.ts`). */
    reactions: {
        /**
         * What counts as a reaction. The player `turned` when their heading leaves the way they have faced, which
         * follows it over `easeSeconds`, by `angle` radians: more than any corner. One more look back within
         * `restSeconds` is the same one, and having looked back `calmSeconds` before, they already were.
         * They `froze` when still for `seconds`, and `ran` when running for as long, against the share of the
         * last `baselineSeconds` they had been moving, at least, or running, at most.
         */
        signs: {
            turned: { angle: 1.7, easeSeconds: 1, restSeconds: 4, calmSeconds: 8 },
            froze: { seconds: 1, moving: 0.5 },
            ran: { seconds: 0.5, running: 0.35 },
            baselineSeconds: 4,
        },
        /** Seconds into a sound before it can be made out; those left out are heard at once. */
        madeOutAfter: { swell: 3, ringing: 2.5, runner: 0.4, breath: 0.4 } as Partial<
            Record<UneasySound['kind'], number>
        >,
        /** Seconds after the last of a moment in which what the player does still answers it. */
        afterSeconds: 4,
        /** How near a door shutting behind must be, in metres, for walking on to mean it was ignored. */
        doorHeardWithin: 8,
        /** Seconds of walking over which a reaction fades to about a third, and what is too little to keep. */
        fadeSeconds: 1800,
        forgotten: 0.05,
        /** Reactions' worth of doubt: the higher, the more of them it takes to lean the odds. */
        doubt: 1.5,
        /** The least and the most a kind's odds are scaled by, always ignored or always moving the player. */
        odds: [0.4, 2] as [number, number],
        /** A kind that works at least `changesFrom` returns changed, within these ranges (see `Variation`). */
        variation: {
            changesFrom: 0.3,
            near: [0, 0.25] as [number, number],
            far: [0.75, 1] as [number, number],
            quick: [0.7, 0.85] as [number, number],
            slow: [1.2, 1.5] as [number, number],
            extras: [-1, 1, 2],
        },
        /**
         * Each sign, after a moment, that the player expects another, adds to their wariness, up to `most`, and
         * it fades over `fadeSeconds`. From `from` on, nothing comes, for at most `longestHold` seconds beyond
         * the usual rest.
         */
        wariness: {
            signs: { turned: 1, froze: 0.5, ran: 0, ignored: 0 },
            from: 1.3,
            most: 3,
            fadeSeconds: 60,
            longestHold: 150,
        },
    },
} as const;

/**
 * How strongly a place presses towards a moment, from its zone, its room, a dead end, strangeness and its
 * mood, as the dream coloured it (`tint`).
 */
export const pressureOf = (
    zone: ZoneId,
    room: ArchetypeId,
    deadEnd: boolean,
    strangeness: number,
    mood: Mood,
    tint?: MoodTint,
): number => {
    const base = uneaseConfig.zones[zone] * tintedTraits(mood, tint).unease;
    if (base <= 0) return 0;

    const roomFactor = uneaseConfig.rooms[room] ?? 1;
    return (base * roomFactor + uneaseConfig.strangeness * strangeness) * (deadEnd ? uneaseConfig.deadEnd : 1);
};

/**
 * Whether the chunk at `coordinates`, pressing as hard as `pressure`, holds a spot that sets a moment off as
 * the player walks in. Seeded, so the same place always does.
 */
export const isHaunted = (seed: number, { x, z }: ChunkCoordinates, pressure: number): boolean =>
    hashUnit(seed, x, z, 'haunted') < Math.min(uneaseConfig.haunting.most, uneaseConfig.haunting.chance * pressure);
