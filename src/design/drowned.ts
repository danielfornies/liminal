import { typedEntries } from '../shared/objects';
import type { Mood } from '../types/moods';
import type { ChunkRecord, ZoneId } from '../types/world';
import { type ArchetypeId, archetypes, type RoomOdds } from './archetypes';
import { floodConfig } from './floods';
import { type WaveManner, waveMannerOf, waveManners } from './greatWave';
import { starsOfFinish } from './hotelStars';
import { familyThemes, type JourneyEdition } from './journey';
import { isOnceOnly } from './onceOnly';
import type { FamilyId } from './worldConfig';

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
        cave: [
            'leviathan',
            'drownedVillage',
            'riverFall',
            'cavern',
            'sinkhole',
            'chasm',
            'lakeShore',
            'greatPillar',
            'iceCave',
            'piercedRoof',
        ],
        winterGarden: ['crownWalk'],
        metro: ['metroFloodRoom', 'metroEscapeShaft', 'metroEscalator', 'metroSplit'],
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

/** What the sea goes by of a room. */
export type Drownable = Pick<ChunkRecord, 'zone' | 'archetype' | 'finish'>;

/** Whether the sea would stand in a room, were it to come through it. */
export const takesTheSea = ({ zone, archetype, finish }: Drownable): boolean => {
    const spared = places[zone];
    if (!spared || spared.includes(archetype) || isOnceOnly(archetype) || archetypes[archetype].seafront) return false;

    return zone !== 'hotel' || starsOfFinish(finish) <= drownedConfig.bestStars;
};

/**
 * How high the sea stands over the floors of a walk `past` chunks after its last shore, `left` of it lying between that and the end,
 * where it drains so many times as `slowly` as it does.
 */
export const seaStandsAt = (past: number, left: number, slowly = 1): number => {
    const { depths, reach } = drownedConfig;
    const length = Math.min(reach[1], Math.max(reach[0], left / depths.length)) * slowly;
    return depths[Math.min(depths.length - 1, Math.max(0, Math.floor(past / length)))];
};

/** The highest the sea may stand in a room a save tells of. */
export const drownedMost = Math.max(...drownedConfig.depths, floodConfig.depth[1]);

/** The places that were as good as drowned before the sea came, and need none of it. */
const alwaysWet: readonly ZoneId[] = ['swamp', 'cemetery', 'gasworks', 'nightPools', 'poolrooms', 'spa', 'courtyard'];

/** How little of a dry family's weight is left past a shore the sea came in by, and how much sooner one that suits it comes. */
const soaking = { least: 0.04, eagerness: 2 } as const;

/**
 * The odds of each family of places past a shore the sea has come in by: those it could stand in, or that are swamp and graves
 * already, before any desert or any sky.
 */
export const soakedOdds = (
    odds: Partial<Record<FamilyId, number>>,
    edition: JourneyEdition,
): Partial<Record<FamilyId, number>> =>
    Object.fromEntries(
        typedEntries(odds).map(([family, weight = 0]) => {
            const themes = typedEntries(familyThemes(family, edition).zones);
            const sum = (of: typeof themes) => of.reduce((total, [, share = 0]) => total + share, 0);
            const wet = sum(themes.filter(([zone]) => places[zone] || alwaysWet.includes(zone))) / (sum(themes) || 1);
            return [family, weight * Math.max(soaking.least, wet ** soaking.eagerness)];
        }),
    );

/** How much of a room's own odds is left in a dream the sea stands in all of, where it would not stand in that room. */
const spared = 0.12;

/** The odds of the rooms of a place in such a dream: few that it would have filled to the ceiling. */
export const sunkenOdds = (zone: ZoneId, odds: RoomOdds): RoomOdds => {
    const dry = places[zone];
    if (!dry) return odds;

    return Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => [id, dry.includes(id) ? weight * spared : weight]),
    );
};
