import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';

/**
 * Now and then, something is wrong. Steps keep pace a beat behind yours; the lights stutter and die; the
 * hum drains out of the air and leaves a ringing; breath, close, at one shoulder; a door you passed swings
 * shut; something dark stands at the edge of sight and is gone when you look. Nothing ever happens. These
 * moments come rarely, and most where the place is close and dark, far from home, or strange.
 *
 * `pressure` scales how often they come: a place's zone sets it, its room may raise it, and dead ends and
 * the fraying of the world raise it further. Home has none.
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
        brutalist: 0.8,
        parking: 1,
        arcade: 0.6,
        street: 0.55,
        alley: 0.9,
        megablock: 0.6,
        sewer: 1.3,
        amberHalls: 0.5,
        field: 0.25,
        desert: 0.2,
        poolrooms: 0.45,
        forest: 1.1,
        canyon: 0.5,
        cave: 1.3,
        megastructure: 0.85,
        furnitureStore: 0.75,
        fair: 0.95,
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
    /** Relative odds of each kind of moment, where it can play. */
    weights: {
        follower: 3,
        brownout: 2.2,
        hush: 2,
        breath: 1.4,
        whisper: 1,
        runner: 1.4,
        knock: 1.6,
        doorShut: 1.6,
        swell: 1.8,
        glimpse: 1.1,
    } satisfies Record<UneaseKind, number>,
} as const;

/** How strongly a place presses towards a moment, from its zone, its room, a dead end and strangeness. */
export const pressureOf = (zone: ZoneId, room: ArchetypeId, deadEnd: boolean, strangeness: number): number => {
    const base = uneaseConfig.zones[zone];
    if (base <= 0) return 0;

    const roomFactor = uneaseConfig.rooms[room] ?? 1;
    return (base * roomFactor + uneaseConfig.strangeness * strangeness) * (deadEnd ? uneaseConfig.deadEnd : 1);
};
