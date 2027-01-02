import { typedEntries } from '../shared/objects';
import type { Mood, MoodTint } from '../types/moods';
import type { WeatherState, WeatherTraits } from '../types/weather';
import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { endlessWeather, isEndlessRoom } from './endlessRooms';
import { evenedOdds } from './fullness';
import { hillEstateConfig, isEstateRoom } from './hillEstate';
import { tintedTraits } from './moods';

export type WeatherOdds = Partial<Record<WeatherState, number>>;
type FrontKinds = Partial<Record<WeatherState, 'wall' | 'shelf'>>;

const frontKinds: FrontKinds = { dustStorm: 'wall', blizzard: 'wall', storm: 'shelf' };

/** Where the player stands, as the weather reads it. */
export type WeatherPlace = {
    zone: ZoneId;
    archetype: ArchetypeId;
    mood: Mood;
    tint?: MoodTint;
    strangeness?: number;
    hold?: number;
    /** Whether it is always a calm clear day there, as on the streets of home on the way out. */
    isStill?: boolean;
};

/**
 * The weather over the open air. One weather holds over the player for a spell, then turns slowly into
 * another that the place can have, as its zone, its room and its mood allow (`world/WeatherSpells.ts`).
 */
export const weatherConfig = {
    /** What each weather does to a place open to the sky. */
    states: {
        clear: {
            fill: 1.05,
            sun: 1.1,
            haze: 0.75,
            hazeFloor: 0,
            hazeTint: [1, 1, 1],
            hazeGlow: 0,
            groundMist: 0,
            clouds: -0.35,
            wind: 0.7,
            gustiness: 0.8,
            banks: 0.15,
            walls: 0,
            dust: 0.7,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        overcast: {
            fill: 0.8,
            sun: 0.3,
            haze: 1.15,
            hazeFloor: 0.012,
            hazeTint: [0.94, 0.96, 1],
            hazeGlow: 0.1,
            groundMist: 0,
            clouds: 0.55,
            wind: 1,
            gustiness: 0.9,
            banks: 0.25,
            walls: 0.2,
            dust: 1,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        // The thin mist of heaven's mornings.
        mist: {
            fill: 0.95,
            sun: 0.6,
            haze: 1.05,
            hazeFloor: 0.06,
            hazeTint: [1.06, 1.07, 1.08],
            hazeGlow: 0.7,
            groundMist: 0,
            clouds: 0.4,
            wind: 0.35,
            gustiness: 0.5,
            banks: 0.7,
            walls: 0.45,
            dust: 0.4,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        fog: {
            fill: 0.9,
            sun: 0.3,
            haze: 1.05,
            hazeFloor: 0.075,
            hazeTint: [1.06, 1.07, 1.08],
            hazeGlow: 0.8,
            groundMist: 1,
            clouds: 0.6,
            wind: 0.35,
            gustiness: 0.5,
            banks: 0.6,
            walls: 0.85,
            dust: 0.4,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        gale: {
            fill: 1,
            sun: 0.85,
            haze: 1,
            hazeFloor: 0,
            hazeTint: [1, 1, 1],
            hazeGlow: 0,
            groundMist: 0,
            clouds: 0.15,
            wind: 2.2,
            gustiness: 1.5,
            banks: 0.3,
            walls: 0,
            dust: 2,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        drizzle: {
            fill: 0.78,
            sun: 0.25,
            haze: 1.25,
            hazeFloor: 0.025,
            hazeTint: [0.9, 0.93, 0.98],
            hazeGlow: 0.25,
            groundMist: 0,
            clouds: 0.6,
            wind: 0.9,
            gustiness: 0.8,
            banks: 0.35,
            walls: 0.5,
            dust: 0.4,
            rain: 0.35,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        rain: {
            fill: 0.68,
            sun: 0.18,
            haze: 1.4,
            hazeFloor: 0.035,
            hazeTint: [0.82, 0.87, 0.95],
            hazeGlow: 0.2,
            groundMist: 0,
            clouds: 0.8,
            wind: 1.3,
            gustiness: 1.1,
            banks: 0.35,
            walls: 0.7,
            dust: 0.2,
            rain: 0.85,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        dustStorm: {
            fill: 0.7,
            sun: 0.35,
            haze: 1.5,
            hazeFloor: 0.08,
            hazeTint: [1.15, 0.98, 0.75],
            hazeGlow: 0.35,
            groundMist: 0,
            clouds: 0.25,
            wind: 2.6,
            gustiness: 1.4,
            banks: 0.75,
            walls: 0.9,
            dust: 3,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        // Flickers in the cloud far off, and the thunder long after them, low and rolling.
        distantStorm: {
            fill: 0.75,
            sun: 0.45,
            haze: 0.85,
            hazeFloor: 0.005,
            hazeTint: [0.7, 0.76, 0.9],
            hazeGlow: 0.1,
            groundMist: 0,
            clouds: 0.12,
            wind: 1.4,
            gustiness: 1.3,
            banks: 0.3,
            walls: 0.2,
            dust: 1.2,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 0.6,
            strikesPerMinute: 3,
            strikeMeters: [4000, 12_000],
        },
        // The air gone clear and still, and one cloud standing over half the sky with lightning going through it.
        thunderhead: {
            fill: 0.62,
            sun: 0.8,
            haze: 0.6,
            hazeFloor: 0,
            hazeTint: [0.62, 0.7, 0.86],
            hazeGlow: 0,
            groundMist: 0,
            clouds: -0.2,
            wind: 0.45,
            gustiness: 1.6,
            banks: 0.15,
            walls: 0,
            dust: 0.8,
            rain: 0,
            snow: 0,
            aurora: 0,
            thunderheads: 1,
            strikesPerMinute: 13,
            strikeMeters: [7000, 15_000],
        },
        storm: {
            fill: 0.5,
            sun: 0.1,
            haze: 1.5,
            hazeFloor: 0.04,
            hazeTint: [0.44, 0.5, 0.62],
            hazeGlow: 0,
            groundMist: 0,
            clouds: 1,
            wind: 2.2,
            gustiness: 1.6,
            banks: 0.4,
            walls: 0.8,
            dust: 0.3,
            rain: 1,
            snow: 0,
            aurora: 0,
            thunderheads: 0,
            strikesPerMinute: 6,
            strikeMeters: [250, 2500],
        },
        // Heavy flakes straight down, and hardly a sound.
        snowfall: {
            fill: 0.95,
            sun: 0.25,
            haze: 1.3,
            hazeFloor: 0.028,
            hazeTint: [1, 1.01, 1.03],
            hazeGlow: 0.45,
            groundMist: 0,
            clouds: 0.75,
            wind: 0.4,
            gustiness: 0.6,
            banks: 0.3,
            walls: 0.4,
            dust: 0.3,
            rain: 0,
            aurora: 0,
            thunderheads: 0,
            snow: 0.5,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        // The world gone to a few white metres, thinning in the lulls so that something shows and is gone again.
        blizzard: {
            fill: 0.8,
            sun: 0.06,
            haze: 2,
            hazeFloor: 0.105,
            hazeTint: [0.98, 1, 1.04],
            hazeGlow: 0.75,
            groundMist: 0.35,
            clouds: 1,
            wind: 2.8,
            gustiness: 1.5,
            banks: 0.7,
            walls: 0.85,
            dust: 3,
            rain: 0,
            aurora: 0,
            thunderheads: 0,
            snow: 1,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
        northernLights: {
            fill: 0.62,
            sun: 0.7,
            haze: 0.5,
            hazeFloor: 0,
            hazeTint: [0.72, 0.95, 0.92],
            hazeGlow: 0,
            groundMist: 0,
            clouds: -0.9,
            wind: 0.35,
            gustiness: 0.6,
            banks: 0.15,
            walls: 0,
            dust: 0.4,
            rain: 0,
            snow: 0,
            aurora: 1,
            thunderheads: 0,
            strikesPerMinute: 0,
            strikeMeters: [0, 0],
        },
    } satisfies Record<WeatherState, WeatherTraits> as Record<WeatherState, WeatherTraits>,
    /**
     * What each weather can turn into when its spell ends, besides staying as it is: a storm comes on
     * through a distant one, a thunderhead or out of the rain, and clears through rain or into the distance again. A blizzard
     * comes on out of falling snow or a gale, and blows itself out into them.
     */
    turns: {
        clear: ['overcast', 'mist', 'fog', 'gale', 'distantStorm', 'thunderhead', 'northernLights'],
        overcast: ['clear', 'mist', 'fog', 'drizzle', 'gale', 'distantStorm', 'snowfall'],
        mist: ['clear', 'overcast', 'drizzle'],
        fog: ['clear', 'overcast', 'drizzle', 'snowfall'],
        gale: ['clear', 'overcast', 'dustStorm', 'distantStorm', 'thunderhead', 'blizzard'],
        drizzle: ['overcast', 'mist', 'fog', 'rain'],
        rain: ['drizzle', 'overcast', 'storm'],
        dustStorm: ['gale', 'clear'],
        distantStorm: ['clear', 'overcast', 'gale', 'thunderhead', 'rain', 'storm'],
        thunderhead: ['distantStorm', 'storm', 'gale'],
        storm: ['rain', 'distantStorm', 'thunderhead'],
        snowfall: ['overcast', 'fog', 'blizzard', 'clear'],
        blizzard: ['snowfall', 'gale'],
        northernLights: ['clear', 'overcast'],
    } satisfies Record<WeatherState, readonly WeatherState[]> as Record<WeatherState, readonly WeatherState[]>,
    /**
     * The odds of each weather over each open-air zone. A zone left out is under a roof: there the weather of
     * the last open place goes on unseen, heard only in its rain and thunder.
     */
    zones: {
        field: {
            clear: 3,
            overcast: 3,
            fog: 2,
            gale: 2,
            drizzle: 1.5,
            rain: 1.5,
            distantStorm: 1,
            storm: 0.6,
            thunderhead: 0.7,
        },
        downs: {
            clear: 8,
            overcast: 1,
            fog: 0.3,
            gale: 2,
            distantStorm: 1,
            rain: 0.5,
            thunderhead: 0.9,
        },
        cornfield: {
            clear: 3,
            overcast: 3,
            fog: 3,
            gale: 1,
            distantStorm: 1.5,
            drizzle: 0.5,
            thunderhead: 1,
        },
        // Winter sun on the south side of a cliff, and now and then the sea's own weather.
        cliffTerraces: { clear: 7, overcast: 1, fog: 0.8, gale: 0.7, drizzle: 0.5, distantStorm: 0.6 },
        backyards: {
            clear: 2,
            overcast: 4,
            fog: 2,
            drizzle: 2,
            rain: 1.5,
            gale: 0.5,
            storm: 0.4,
            thunderhead: 0.3,
        },
        courtyard: {
            clear: 5,
            overcast: 3,
            fog: 1,
            drizzle: 1.5,
            rain: 1.5,
            storm: 0.4,
        },
        // Now and then a cold fog lies over the dunes, as it does where a desert meets the sea.
        desert: {
            clear: 5,
            fog: 0.4,
            gale: 2,
            dustStorm: 2,
            overcast: 0.5,
            distantStorm: 0.8,
            storm: 0.2,
            thunderhead: 0.9,
        },
        forest: { overcast: 2, fog: 3, drizzle: 2, rain: 1.5, clear: 1.6, distantStorm: 0.8, storm: 0.5 },
        cemetery: {
            fog: 4,
            overcast: 2,
            drizzle: 2,
            rain: 1.2,
            clear: 0.8,
            distantStorm: 1,
            storm: 0.5,
            thunderhead: 0.5,
        },
        fair: {
            overcast: 3,
            gale: 2,
            drizzle: 1.5,
            rain: 1,
            fog: 2,
            clear: 1,
            distantStorm: 1.5,
            storm: 0.8,
            thunderhead: 0.6,
        },
        // A spring day over the overgrown park, mostly fair, the clouds high and broken.
        ghostPark: {
            clear: 3,
            overcast: 2.5,
            fog: 1.5,
            drizzle: 1,
            gale: 1,
            rain: 0.6,
            distantStorm: 0.6,
            thunderhead: 0.4,
        },
        // A still night over the fair, now and then a fog off the ground, the lamps glowing into it, or rain on the canvas.
        nightFair: {
            clear: 3,
            overcast: 2,
            fog: 2,
            drizzle: 1.5,
            rain: 1,
            distantStorm: 1,
            storm: 0.4,
            thunderhead: 0.5,
        },
        // Cold air pools between the walls, and some spells fill them with fog.
        canyon: {
            clear: 4,
            fog: 1.2,
            gale: 2.5,
            overcast: 1,
            distantStorm: 1,
            drizzle: 0.3,
            storm: 0.3,
            thunderhead: 0.6,
        },
        street: { rain: 4, drizzle: 3, overcast: 1.5, fog: 1, distantStorm: 1, storm: 1, thunderhead: 0.4 },
        // A clear night, or fog that has come up the lanes from below.
        oldTown: { clear: 4, fog: 2.4, overcast: 1.6, drizzle: 1.4, rain: 0.8, distantStorm: 0.8 },
        alley: { rain: 4, drizzle: 3, fog: 1.2, overcast: 0.8, storm: 1 },
        // It always rains on the megablocks; only how hard changes.
        megablock: { rain: 5, drizzle: 2, storm: 1.5 },
        // Heaven is fair: a morning mist over the flowers now and then, a shower.
        japaneseGarden: { clear: 12, fog: 0.2, overcast: 0.3, drizzle: 0.3 },
        meadow: { clear: 6, overcast: 0.6, mist: 0.8, drizzle: 0.6 },
        // Above the clouds the sky is always clear, but for a bank of cloud rolling through.
        skyway: { clear: 7, mist: 1 },
        // Over hell on earth a storm is nearly always rolling in the cloud below, never breaking over the ways.
        fallenSky: { distantStorm: 6, gale: 1, clear: 0.5 },
        sea: {
            overcast: 2.5,
            fog: 1.6,
            drizzle: 1.4,
            rain: 1.2,
            gale: 1.6,
            distantStorm: 2,
            clear: 1.6,
            storm: 0.8,
            thunderhead: 1.1,
        },
        // Snow more often than not, a blizzard to be sat out, and the nights in between hard and clear.
        winter: { snowfall: 3, blizzard: 1.8, northernLights: 2.2, clear: 1.6, overcast: 1.4, gale: 1.4, fog: 1 },
        // The fog never lifts off the swamps.
        swamp: { fog: 1 },
        // Smog that never lifts, and rain that comes down black.
        gasworks: {
            overcast: 3,
            fog: 2.5,
            drizzle: 1.5,
            rain: 1,
            distantStorm: 1.5,
            gale: 1,
            storm: 0.6,
            thunderhead: 0.5,
        },
    } satisfies Partial<Record<ZoneId, WeatherOdds>> as Partial<Record<ZoneId, WeatherOdds>>,
    /** Rooms that lean the weather over them: each weather's odds there are multiplied by these. */
    rooms: {
        orchard: { drizzle: 1.5, fog: 1.3 },
        monument: { gale: 1.5, overcast: 1.3 },
        pylonLine: { gale: 1.5, distantStorm: 2.5, thunderhead: 2.5, storm: 1.5 },
        scarecrowField: { fog: 2, overcast: 1.5 },
        dunes: { gale: 1.5, dustStorm: 2 },
        saltPan: { clear: 2, distantStorm: 2, thunderhead: 2.5 },
        oasis: { clear: 2, dustStorm: 0.5 },
        motel: { distantStorm: 2, thunderhead: 2 },
        bog: { fog: 3 },
        streamCrossing: { fog: 1.5, drizzle: 1.5 },
        clearing: { clear: 2 },
        ancientGrove: { fog: 2 },
        pinewood: { drizzle: 1.5 },
        ghostTrain: { fog: 2 },
        hauntedHouse: { distantStorm: 2, storm: 2 },
        bigWheel: { gale: 2 },
        slot: { gale: 1.5 },
        narrows: { distantStorm: 2 },
        reactorRuin: { fog: 1.5, drizzle: 1.5 },
        substation: { distantStorm: 2, storm: 2 },
        flareYard: { gale: 2, clear: 1.5 },
        wash: { distantStorm: 2, storm: 1.5 },
        dryFall: { storm: 2 },
        hangingGarden: { drizzle: 2, fog: 1.5 },
        overpass: { gale: 2 },
        antennaRoof: { gale: 2, storm: 2.5 },
        neonCanyon: { storm: 1.5 },
        snowfield: { blizzard: 1.8, northernLights: 1.4 },
        frozenLake: { northernLights: 2.5, clear: 1.4 },
        planeWreck: { blizzard: 2 },
        wolfRidge: { gale: 1.6, northernLights: 1.5 },
        snowCrowd: { fog: 2, snowfall: 1.5 },
        snowySpruces: { snowfall: 1.6 },
        hotSpring: { snowfall: 1.5, northernLights: 1.5 },
        crowTree: { overcast: 1.6 },
        // The first sight of the sea is what anyone comes out there for: whatever hides it lifts.
        seaBank: { fog: 0.02, mist: 0.3 },
        seaCliff: { fog: 0.02, mist: 0.3 },
        windingCliff: { fog: 0.02, mist: 0.3 },
        carvedCliff: { fog: 0.02, mist: 0.25 },
        hangingGardens: { fog: 0.02, mist: 0.2 },
    } satisfies Partial<Record<ArchetypeId, WeatherOdds>> as Partial<Record<ArchetypeId, WeatherOdds>>,
    /** The places under glass, and the open place each has the weather of: it is seen through the panes all the way. */
    underGlass: { winterGarden: 'japaneseGarden' } satisfies Partial<Record<ZoneId, ZoneId>> as Partial<
        Record<ZoneId, ZoneId>
    >,
    /**
     * The place any weather comes out over with the player, and the least seconds it holds there before it may turn. One
     * whose share of the odds there is under `rare` holds no longer than that.
     */
    follows: { zone: 'sea', seconds: 75, rare: 0.03 } satisfies { zone: ZoneId; seconds: number; rare: number },
    /** Seconds a spell of weather holds, at the least and the most, before the mood's pace. */
    spellSeconds: [100, 260],
    /** Seconds one weather takes to turn into the next, before the mood's pace. */
    turnSeconds: 40,
    /**
     * The weathers that come on behind a front, and what it is: a `wall` of dust or snow that stands on the horizon and
     * climbs the sky, or the `shelf` of cloud along the edge of a storm, which slides over. How many seconds they take to
     * turn, and how far into that the front is here.
     */
    fronts: {
        kinds: frontKinds,
        turnSeconds: 85,
        here: 0.68,
        /**
         * The hush under a shelf of cloud, as shares of the turn: when the wind drops and how much of it is left, then when
         * the first gust of the storm strikes and how much harder than the storm itself.
         */
        hush: { falls: [0.2, 0.36], leaves: 0.12, strikes: [0.53, 0.64], hardest: 1.35 },
        /** Lightning goes before a storm: from when to when in the turn it draws near, and how far off it is at first, in metres. */
        lightning: { nears: [0.12, 0.8], from: [4500, 8000] },
    },
    /**
     * How thick the haze of a spell lies against its weather's own, at the least and the most: one fog hangs as a pale
     * veil over the land, and the next shuts out everything past a few steps.
     */
    thickness: [0.45, 1.5],
    /**
     * Places that stand in haze of their own already, and how much of what the weather adds lies there. The ways over the clouds pale in a
     * mist, and their pillars and rails still show. In the neon rain it is always raining, and haze thick enough for a field in the rain
     * would turn every sign's light to milk. It thins and thickens over so many `seconds` on the way in and out.
     */
    ownHaze: { keeps: { skyway: 0.4, megablock: 0.3 }, seconds: 8 } satisfies {
        keeps: Partial<Record<ZoneId, number>>;
        seconds: number;
    },
    /** Seconds before a weather the place cannot have begins to give way, once the player walks into it. */
    outOfPlaceSeconds: 10,
    /** The most, in radians, a new spell turns the wind's heading either way. */
    veer: 0.9,
} as const;

/**
 * The odds of each weather over `place`: its zone's, leaned by its room and its mood, and evened out by how strange
 * it is, so the sky's rarest weathers come where the dream frays. Where its mood has hold of it (`moodHold.ts`) the mood
 * leans it up to twice as hard. Under a roof there are none, save one of glass and the rooms of the megastructure that look out on it.
 */
export const weatherOdds = ({
    zone,
    archetype,
    mood,
    tint,
    strangeness = 0,
    hold = 0,
    isStill = false,
}: WeatherPlace): WeatherOdds | undefined => {
    if (isStill) return { clear: 1 };

    const odds = isEndlessRoom(archetype)
        ? endlessWeather.odds
        : weatherConfig.zones[weatherConfig.underGlass[zone] ?? zone];
    if (!odds) return undefined;

    const rooms: Partial<Record<ArchetypeId, WeatherOdds>> = weatherConfig.rooms;
    const room: WeatherOdds = rooms[archetype] ?? (isEstateRoom(archetype) ? hillEstateConfig.weather.leans : {});
    const leaning: WeatherOdds = tintedTraits(mood, tint).weather;
    return Object.fromEntries(
        typedEntries(evenedOdds(odds, strangeness)).map(([state, weight = 0]) => [
            state,
            weight * (room[state] ?? 1) * (leaning[state] ?? 1) ** (1 + hold),
        ]),
    );
};

/** How quickly the weather turns over `place`, by its mood as the dream coloured it, 1 as usual. */
export const weatherPace = ({ mood, tint, archetype }: WeatherPlace): number => {
    const own = isEstateRoom(archetype)
        ? hillEstateConfig.weather.pace
        : isEndlessRoom(archetype)
          ? endlessWeather.pace
          : 1;
    return tintedTraits(mood, tint).weatherPace * own;
};
