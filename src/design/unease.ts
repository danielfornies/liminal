import { hashUnit } from '../shared/random';
import type { Mood, MoodTint } from '../types/moods';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { tintedTraits } from './moods';

/**
 * Now and then, something is wrong. Steps keep pace a beat behind yours; the lights stutter and die; the
 * hum drains out of the air and leaves a ringing; breath, close, at one shoulder; a door you passed swings
 * shut; something dark stands at the edge of sight and is gone when you look. Nothing ever happens. These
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
        megablock: 0.6,
        sewer: 1.3,
        amberHalls: 0.5,
        field: 0.25,
        desert: 0.2,
        poolrooms: 0.45,
        forest: 1.1,
        cemetery: 1.3,
        canyon: 0.5,
        cave: 1.3,
        catacombs: 1.5,
        hell: 1.8,
        megastructure: 0.85,
        furnitureStore: 0.75,
        fair: 0.95,
        ghostPark: 0.7,
        nightFair: 1,
        fairHall: 1.05,
        bedroom: 0,
        realBedroom: 0,
        house: 0,
    } satisfies Record<ZoneId, number>,
    /** Rooms that press harder than their zone: close, low, flooded. */
    rooms: {
        floodedCulverts: 3,
        drownedPassage: 3,
        crawlDucts: 3,
        culverts: 3,
        crawlway: 2.5,
        servantsPassages: 2.5,
        wallPassages: 2.5,
        ginnels: 2,
    } satisfies Partial<Record<ArchetypeId, number>> as Partial<Record<ArchetypeId, number>>,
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
