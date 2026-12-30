import type { Mood } from '../types/moods';
import type { ChunkRecord, ZoneId } from '../types/world';
import { type ArchetypeId, archetypes } from './archetypes';
import { floodConfig } from './floods';
import { type WaveManner, waveMannerOf, waveManners } from './greatWave';
import { starsOfFinish } from './hotelStars';
import { isOnceOnly } from './onceOnly';

/**
 * What is left standing in water past the last shore of a dream whose great wave was a black one: the sea has been through
 * every room under a roof that would hold it, and is draining away towards the front door. It stands at the waist by the
 * shore, and lower in each `reach` of the walk after it, down to the ankles, where it stays.
 */
export const drownedConfig = {
    /** How high it stands over the floor in each reach, in metres: never so high that whoever crouches in it goes under. */
    depths: [0.88, 0.7, 0.52, 0.34, 0.16],
    /** How many chunks of the walk a reach is, at the least and the most, however much of the walk is left. */
    reach: [3, 8],
    /** The stars of the best hotel it got into. */
    bestStars: 3,
    /**
     * The places that drown, and the rooms of each that do not: those with a floor lower than their doors, which would fill to
     * the ceiling, those with water of their own, and those over a drop or under the sky, where water would stand on nothing.
     */
    places: {
        hotel: ['penthouse'],
        flats: ['cellarStair', 'lightCourt'],
        houses: ['cellarSteps', 'openToSky'],
        service: ['plantBasement', 'drainRuns'],
        office: ['stairwellVoid', 'archiveBasement', 'voidOffice'],
        school: ['campusQuad'],
        parking: ['helixRamp', 'rampWell', 'floodedDeck', 'rooftopDeck', 'carRamp'],
        arcade: [],
        furnitureStore: [],
        brutalist: ['sunkenForum', 'abyss', 'cisternCulverts', 'bridgeShaft'],
        club: ['clubIsland'],
        gallery: ['pyramidHall'],
        palace: ['crystalFalls'],
        cathedral: ['drownedNave', 'sacristy', 'rooflessChoir'],
        catacombs: ['bellWell', 'floodedCrypt', 'boneWell'],
        works: ['smelter'],
        fairHall: [],
        winterGarden: ['crownWalk'],
        metro: ['metroFloodRoom', 'metroEscapeShaft', 'metroEscalator'],
        sewer: [
            'sewerChannel',
            'sewerJunction',
            'stormCistern',
            'sewerCascade',
            'outfallGrille',
            'weirGallery',
            'siphonChamber',
            'eggJunction',
            'chandelierHall',
            'thousandMouths',
        ],
    } satisfies Partial<Record<ZoneId, readonly ArchetypeId[]>>,
} as const;

const places: Partial<Record<ZoneId, readonly ArchetypeId[]>> = drownedConfig.places;

/** Whether the wave off a bay of this mood is one that comes in. */
export const comesIn = (mood: Mood): boolean => {
    const manner: WaveManner = waveManners[waveMannerOf[mood]];
    return manner === waveManners.black;
};

/** Whether the sea would stand in a room, were it to come through it. */
export const takesTheSea = ({
    zone,
    archetype,
    finish,
}: Pick<ChunkRecord, 'zone' | 'archetype' | 'finish'>): boolean => {
    const spared = places[zone];
    if (!spared || spared.includes(archetype) || isOnceOnly(archetype) || archetypes[archetype].seafront) return false;

    return zone !== 'hotel' || starsOfFinish(finish) <= drownedConfig.bestStars;
};

/** How high the sea stands over the floors of a walk `past` chunks after its last shore, `left` of it lying between that and the end. */
export const seaStandsAt = (past: number, left: number): number => {
    const { depths, reach } = drownedConfig;
    const length = Math.min(reach[1], Math.max(reach[0], left / depths.length));
    return depths[Math.min(depths.length - 1, Math.max(0, Math.floor(past / length)))];
};

/** The highest the sea may stand in a room a save tells of. */
export const drownedMost = Math.max(...drownedConfig.depths, floodConfig.depth[1]);
