import { clamp, lerp, smoothstep } from '../shared/math';
import { typedEntries, typedKeys } from '../shared/objects';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { type ChunkCoordinates, outwardOf, sides, type ZoneId } from '../types/world';
import { chunkKey, edgeKey, neighborOf, sideToward } from '../world/chunkKeys';
import type { ArchetypeId } from './archetypes';
import { type Arrival, arrivalIn } from './arrivals';
import { type Bays, landsEndOf, layBays, seawardWidthAt } from './coastBays';
import type { SeaProfile } from './coastLand';
import { homeRailway } from './homeRailway';
import {
    type DealtGround,
    type DealtStretch,
    dealPlaces,
    nextFamilies,
    placeOrderConfig,
    waysBeside,
} from './placeOrder';
import { type DreamStep, dreamKey, dreamOf, type RuledDream, useDream, type WorldPreset, worldPreset } from './presets';
import { deepPlaces } from './seaLock';
import { type Climates, transitionConfig } from './transitions';
import { bedroomConfig, type FamilyId, type HomeDoor, regionConfig, type ZoneOdds } from './worldConfig';
import { zones } from './zones';

/**
 * Every world is one long walk. From the bedroom, a winding band of places runs out to a far end, and the
 * way out waits there, most often at its very tip. The band is wide enough for many ways through, and
 * themes follow one another along it, each family of places giving way slowly to a related one, so the
 * walk drifts from the baths through whatever this world holds to somewhere quite different at its end.
 * Off its sides hang dead ends: blind ways behind a shut, narrow, plain door, which a walker heading on
 * mostly passes by, and which end in the strangest room around. Beyond the band and its dead ends the
 * world goes on, but walled off. Lengths are in chunks.
 */
export const journeyConfig = {
    /** How far the band may set off from straight out of the bedroom door, either way, in radians. */
    headingSpread: 0.55,
    /** The band winds from side to side this far, over this length, after running straight this far. */
    meander: { amplitude: 6, wavelength: 26, straightFor: 8 },
    /** Half the band's width: swelling and narrowing along it, never below `least`. */
    halfWidth: { base: 4.2, swing: 1.8, wavelength: 13, least: 2.6 },
    /**
     * Past the streets of home, where they all join up: how wide the band stays there, half of it, in chunks, and how far past them
     * it narrows, from where to where; how far past them the
     * ground floors lie on their level; and the families that may lie at the ends of them, one each to the left, ahead and to the right,
     * and which of them lies where the railway goes on (`homeRailway.ts`).
     */
    ways: {
        halfWidth: 7.5,
        narrows: [5, 13],
        level: 2.6,
        families: [
            'baths',
            'work',
            'grand',
            'city',
            'land',
            'retail',
            'overgrown',
            'fairground',
            'gardens',
            'learning',
            'art',
            'nightlife',
        ],
        byRail: 'city',
    },
    /** Half the stretch over which one step of a custom dream gives way to the next: short, so each step holds most of its own. */
    stepBlend: 1.5,
    /** Family borders wander this far either way, so they run in fingers rather than straight across. */
    borderWander: { amount: 3, wavelength: 7 },
    /** Zones that leak in anywhere: they say nothing about which families belong together. */
    leaksAnywhere: ['poolrooms'] as readonly ZoneId[],
    /**
     * Zones that came to families which had their order already: they say nothing about it either, so that worlds
     * being walked keep the course they set out on.
     */
    latecomers: ['mainframe', 'metro', 'cliffTerraces', 'oldTown', 'viaduct', 'airport'] as readonly ZoneId[],
    /** Walls across the band's run, between rooms one after the other on the way, are this much rarer. */
    forwardWalls: 0.5,
    /**
     * How many times planning looks for pockets of rooms with one way in, as opening one may leave another, and
     * the most rooms of a pocket it walls off where no second way can be opened.
     */
    pockets: { passes: 12, mostWalled: 6 },
    exit: {
        /** Odds that the exit stands at the far end; otherwise anywhere in the band past `elsewhereFrom`. */
        farEndOdds: 0.8,
        /** How far back from the furthest reachable room the far end reaches. */
        tipDepth: 2.5,
        elsewhereFrom: 0.55,
    },
    /**
     * What points the way on makes for the next line across the band, one `every` this many chunks along it
     * and at `least` this far ahead, or for the exit before it, looking through at most `mostRooms` rooms.
     */
    onward: { every: 6, least: 2, mostRooms: 260 },
} as const;

/**
 * The shape of a walk. `families` is how many families of themes the band runs through, the least on the
 * shortest band and the most on the longest, or `every` family the dream holds. `blend` is half the stretch
 * over which one family gives way to the next. A custom dream's walk is `stepLength` for each of its steps.
 */
type JourneyShape = {
    length: [number, number];
    families: [number, number] | 'every';
    blend: number;
    stepLength: number;
    /** Whether the families of the stretches ahead are chosen as the dream is walked (`dreamtJourney.ts`). */
    asWalked?: true;
    /**
     * Whether the ways over the clouds run on in long lines, every room there on one (`rooms`, see `skyLines.ts`), or
     * along two lanes far apart with open air between them (`lanes`, see `skyLanes.ts`).
     */
    skyLines?: 'rooms' | 'lanes';
    /**
     * Whether the ways over the clouds always end on the ground, whatever lies past them: at its foot, or in a crater
     * under it before a deep place, with one straight slide all the way down to it (`skySlides.ts`).
     */
    comesToGround?: true;
    /**
     * Whether those lanes keep one level the whole way in long gentle slopes (`skySwells.ts`), are climbed to in one go
     * where the walk begins on them, are joined often, and never end in the air (`world/skyWalk.ts`).
     */
    skySwells?: true;
    /** Whether the fairs have halls standing in them (`precincts.ts`). */
    fairHalls?: boolean;
    /** Whether factories stand in the burning yards, and yards open up in the works (`precincts.ts`). */
    factories?: true;
    /**
     * Whether those yards begin close by the bedroom and stand in every part of the works (`precincts.ts`), and a custom
     * dream's step through the works holds the burning yards too.
     */
    openWorks?: true;
    /** Whether some of those yards lie open over the whole of their precinct, with no factory in it (`openYards.ts`). */
    wideYards?: true;
    /**
     * Whether everything open to the sky lies on the ground and deep places under it, wherever the walk comes from, so that
     * they are gone down to and climbed out of (`groundConfig` in `elevation.ts`).
     */
    keepsLevels?: true;
    /** Whether the streets, the rain, the megastructure, the churches, canyons and snow have places standing in them (`precincts.ts`). */
    mixedDistricts?: true;
    /** Whether the great buildings have courts open to the sky in the middle of them (`precincts.ts`). */
    courts?: true;
    /** Whether great buildings stand by themselves out in the snow and the desert (`precincts.ts`). */
    outposts?: true;
    /** Whether the halls of stone in the desert stand a long way apart, with nothing but dunes between them. */
    loneHalls?: true;
    /** Whether flats stand among the streets and houses between the back gardens, and what else came with them (`precincts.ts`). */
    homes?: true;
    /** Whether the blocks of the neon rain hold none of those flats, only homes built as they are themselves. */
    rainWithoutTenements?: true;
    /** Whether the plainest indoor places, car parks, clubs, stores and sewers, come out under the sky here and there (`precincts.ts`). */
    yards?: true;
    /** Whether houses stand in the corn (`precincts.ts`), and some great buildings have courts of more than one kind (`courts.ts`). */
    farmhouses?: true;
    /** Whether wings of the hotels are one corridor, or one lobby, from end to end (`hotelRuns.ts`). */
    hotelRuns?: true;
    /** Whether blocks of the mainframe stand in the megastructure and among the blocks of the neon rain (`precincts.ts`). */
    machineHalls?: true;
    /** Whether wings of the mainframe are one hall of machines from end to end (`longAisles.ts`). */
    longAisles?: true;
    /** Whether nobody is let into the gardens of the estate on the hill (`hillEstate.ts`). */
    shutGardens?: true;
    /** Whether the metro runs under the city, its lines on through room after room (`metroLines.ts`). */
    metro?: true;
    /** Whether passages for people on foot run on behind the metro's lines from one station to the next (`metroLines.ts`). */
    longPassages?: true;
    /** Whether some floors of the metro are a depot, with its trains left in it (`metroDepots.ts`). */
    depots?: true;
    /** Whether roads on viaducts run between the city and the megastructure (`viaductLines.ts`). */
    viaducts?: true;
    /** Whether an airport stands between the offices, the car parks and the shops (`airportHalls.ts`). */
    airport?: true;
    /** Whether its field is as wide as a real one: three rooms of apron and two of runway, and one airliner (`airportHalls.ts`). */
    wideField?: true;
    /** Whether the airport has the halls before its gates: check-in and security (`airportDepartures.ts`). */
    departures?: true;
    /** Whether some floors of the metro were built lately, with glass along their platforms (`metroLines.ts`). */
    modernStations?: true;
    /** Whether long crossings run out over the gulfs of the megastructure (`causeways.ts`). */
    causeways?: true;
    /** Whether a railway runs through the estate on the hill (`hillEstate.ts`), out of one tunnel and into another. */
    railways?: true;
    /** Whether a convent stands on the cliffs between the hotels, the baths and the church (`cliffs.ts`). */
    cliffs?: true;
    /** Whether an old town stands between the city and the church (`archetypes/oldTown.ts`). */
    oldTown?: true;
    /** Whether each built place has a plan of its own for the ways from room to room (`circulation.ts`). */
    circulation?: true;
    /** Whether unrelated indoor places meet through a relative of both, where they have one (`bandOdds` in `transitions.ts`). */
    kindredBands?: true;
    /**
     * Where the hallway of the player's home that runs to the first room sets off from, the bedroom's door or the
     * house's; another runs from the last room to the exit (`hallways.ts`). None where a world has no hallways.
     */
    hallways?: HomeDoor;
    /** The sea that runs along one side of the band, in bays (`coastBays.ts`), by how its bed goes down. */
    coast?: SeaProfile;
    /**
     * Whether the bays cut into the band, so the shore lies a few rooms from its middle, and come early enough for every
     * custom dream, however short, to have one (`driftInlets` and `customInlets` in `coastBays.ts`).
     */
    inlets?: true;
    /**
     * Whether the sea is come to little by little, each bay of the walk another kind of place (`BayKind` in `coastBays.ts`): in
     * `views` from out of its reach at first, then in `shores` that shut the walk in, too, and then from `paths` down its cliffs, or `stairs` carved in
     * higher ones, or from `gardens` over those.
     */
    unveils?: 'views' | 'shores' | 'paths' | 'stairs' | 'gardens';
    /**
     * Whether each beach ends at a spur of rock by its headlands, soon after the last way down to it, and a custom dream's first
     * shore lies further into it than a few rooms (`headlandsBy` in `coastBays.ts`).
     */
    headlands?: true;
    /** What the ground behind the convent's cliff is, one stretch of it after another (`arrivals.ts`); its open terraces without. */
    arrivals?: readonly Arrival[];
    /** Whether the land climbs away behind the convent's cliff (`landForm.ts`). */
    climbs?: boolean;
    /** Whether the sea lies at one level in every bay, and the land comes down to it from wherever it stands (`landForm.ts`). */
    oneSea?: true;
    /** Whether a spur of rock across a beach reaches out past the lowest tide of its bay (`coast.ts`). */
    tideSpurs?: true;
    /** Whether the bed of the sea has great shapes on it: canyons, holes, stacks and tables of rock (`seaForms.ts`). */
    seaForms?: true;
    /** What lies between two open places that do not belong under one sky (`countryBetween` in `transitions.ts`). */
    climates?: Climates;
    /**
     * How long the streets of home are, in chunks along the band, in a dream that has them (`WorldPreset.homeStreets`): on the
     * way out, from the bedroom, and on the way back to the exit. The walk is that much longer than its `length`, and opens
     * round the bedroom `radius` wide, so that the first side street can be reached whichever way the walk heads off.
     */
    homeStreets?: { leaving: number; returning: number; radius: number };
    /** Whether those streets lie on a hill, the front door near the top of it (`homeHill.ts`): on the way `out` alone, or on the way back as well. */
    homeHill?: 'out' | 'bothWays';
    /**
     * Whether no street of the estate ends but at a place it leads to (`streetNetwork.ts`), and the streets of home begin at the
     * front door, past a patio and a gate.
     */
    joinedStreets?: true;
    /** Whether garages, bars and cellars stand among the houses between those streets (`villaBuildings.ts`). */
    villaBuildings?: true;
    /**
     * Whether a dream that sets off down the streets of home comes through every place there is, each after one it could lie beside
     * (`placeOrder.ts`), and how long such a walk is between those streets, in place of its `length`.
     */
    everyPlace?: { length: [number, number] };
    /** Whether one railway runs the whole length of the streets of home and on into the metro (`homeRailway.ts`). */
    longRailway?: true;
    start: StartShape;
    blindWays: BlindWays;
};

/**
 * How the band opens round the bedroom: as a disc `radius` wide, holding the spa and its back-of-house in a
 * dream that starts in the baths, and how far it reaches `behind` the bedroom, away from the way on.
 */
type StartShape = { radius: number; behind: number };

/** The dead ends hung off the band's sides. */
type BlindWays = {
    /** One every this many chunks along the band, give or take, on either side. */
    spacing: number;
    /** None this close to the bedroom, nor this close to the far end. */
    from: number;
    before: number;
    /** How many rooms deep the blind way runs before any chamber at its end. */
    reach: [number, number];
    /** Odds that it turns once on its way, and that it ends in a chamber of four rooms. */
    turnChance: number;
    chamberChance: number;
    /** Odds that its last room is a glimpse of what lies further on, in a theme from up ahead. */
    glimpseChance: number;
    /** Whether its last room favours the rooms built to be strange, however plausible the world is there. */
    wondrous?: true;
};

const roundTheBedroom: StartShape = { radius: 6, behind: 6 };

/** Out of the bedroom and on: the few rooms behind it only close the way round it. */
const aheadOfTheBedroom: StartShape = { radius: 4.5, behind: 1.5 };

/** Out of a front door that stands in the middle of its streets: they go round the back of the house as well. */
const roundTheHouse: StartShape = { radius: 4.5, behind: 3.6 };

const deepBlindWays: BlindWays = {
    spacing: 7,
    from: 9,
    before: 5,
    reach: [2, 5],
    turnChance: 0.3,
    chamberChance: 0.55,
    glimpseChance: 0.5,
};

/** Fewer, and never more than a room on the way to the wonder at the end. */
const shortBlindWays: BlindWays = {
    spacing: 10,
    from: 9,
    before: 5,
    reach: [1, 2],
    turnChance: 0.3,
    chamberChance: 0,
    glimpseChance: 0.5,
    wondrous: true,
};

/**
 * How long the walk is, by the edition of the rules a world was planned by: a world keeps its edition in
 * its save, so changing how long journeys are never moves the far end of a world already walked. Add an
 * edition, rather than change one, to make journeys of a new shape.
 */
export const journeyEditions = {
    /** The first journeys: a short walk through four families. */
    1: {
        length: [36, 46],
        families: [4, 4],
        blend: 4,
        stepLength: 12,
        start: roundTheBedroom,
        blindWays: deepBlindWays,
    },
    /** A long walk, each family lasting a good stretch of it. */
    2: {
        length: [120, 160],
        families: [5, 6],
        blend: 4,
        stepLength: 12,
        start: roundTheBedroom,
        blindWays: deepBlindWays,
    },
    /**
     * The whole dream, an hour or two on foot: every family it holds, each for a dozen rooms or so, giving
     * way to the next sooner.
     */
    3: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        start: roundTheBedroom,
        blindWays: deepBlindWays,
    },
    /** The whole dream as the third, each family after the first chosen by how the dream is walked as it nears. */
    4: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        start: roundTheBedroom,
        blindWays: deepBlindWays,
    },
    /** As the fourth, the ways over the clouds running on in long lines. */
    5: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        start: roundTheBedroom,
        blindWays: deepBlindWays,
    },
    /** As the fifth, setting straight off from the bedroom, its dead ends few, short and always a wonder. */
    6: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the sixth, unrelated places meeting through a relative of both: the cathedral and hell through the catacombs. */
    7: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        kindredBands: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the seventh, a hallway of the player's own home before its first room and after its last. */
    8: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        kindredBands: true,
        hallways: 'bedroom',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the eighth, halls, glasshouses and pavilions standing in the fairs. */
    9: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        kindredBands: true,
        hallways: 'bedroom',
        fairHalls: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the ninth, the sea along one side of it in bays (`coastBays.ts`). */
    10: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        kindredBands: true,
        hallways: 'bedroom',
        fairHalls: true,
        coast: 'shelf',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the tenth, the sea going down into the deep (`seaProfiles` in `coastLand.ts`). */
    11: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        kindredBands: true,
        hallways: 'bedroom',
        fairHalls: true,
        coast: 'deep',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the eleventh, factories standing in the burning yards and yards opening up in the works. */
    12: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'rooms',
        kindredBands: true,
        hallways: 'bedroom',
        fairHalls: true,
        factories: true,
        coast: 'deep',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twelfth, the ways over the clouds two lanes far apart, straight on along the walk. */
    13: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'bedroom',
        fairHalls: true,
        factories: true,
        coast: 'deep',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirteenth, the sea coming in to meet the walk, and beside every custom dream, even of a single step. */
    14: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'bedroom',
        fairHalls: true,
        factories: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the fourteenth, setting off through the house at night and out of its front door. */
    15: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the fifteenth, buildings standing behind the streets, courts in the megastructure, churches in the graveyards. */
    16: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the sixteenth, courts open to the sky in the middle of the schools, hotels, palaces, galleries, offices and churches. */
    17: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the seventeenth, a hotel snowed in out in the winter, and halls of stone standing in the desert. */
    18: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the eighteenth, with flats, empty houses, two more courts, and great buildings in the woods and the farmland. */
    19: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        homes: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the nineteenth, with car parks, clubs, arcades, furniture stores and sewers open to the sky here and there. */
    20: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        homes: true,
        yards: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twentieth, with empty farmhouses in the corn, and a second kind of court in some of the great buildings. */
    21: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        homes: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-first, the ways over the clouds coming all the way down to the ground, or under it, by one straight slide. */
    22: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        homes: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-second, with no old tenements among the blocks of the neon rain, whose own homes are built as it is. */
    23: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-third, with the halls of stone in the desert a long way apart. */
    24: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-fourth, the works coming out into their yards from close by the bedroom on, in custom dreams too. */
    25: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-fifth, some yards of the works lying open from side to side, wide enough for a sky. */
    26: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-sixth, whatever is open to the sky lying on the ground, and the deep places under it. */
    27: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-seventh, the ways over the clouds climbed to once from home, then running on in long gentle slopes, joined often, none of them ending in the air. */
    28: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-eighth, the sea only glimpsed at the first bay of a walk, and only looked down at from the second (`coastBays.ts`). */
    29: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        unveils: 'views',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the twenty-ninth, the first shore to be walked on a cove, and others cut off by a spur of rock. */
    30: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirtieth, the sea at one level in every bay, and the land coming down to it (`landForm.ts`). */
    31: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-first, the spurs of rock across its beaches standing in deep water even at the lowest tide. */
    32: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-second, a stretch of country between two whose weather never meets: a canyon between the sand and the snow. */
    33: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-third, hotels with wings that are one corridor, or one lobby, from end to end. */
    34: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-fourth, blocks of machines standing in the megastructure and behind the fronts of the neon rain. */
    35: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-fifth, wings of the mainframe that are one hall of machines from end to end. */
    36: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-sixth, the gardens of the estate on the hill shut, and its streets long: whoever comes through it keeps to them. */
    37: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-seventh, the metro running under the city. */
    38: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-eighth, a railway running through the estate on the hill. */
    39: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the thirty-ninth, each built place walked through by a plan of its own: doors in line, a spine, one winding path. */
    40: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        coast: 'deep',
        inlets: true,
        unveils: 'shores',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the fortieth, a convent on the cliffs between the hotels, the baths and the church, and paths that wind down to the sea. */
    41: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'paths',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-first, those cliffs higher and nearly sheer, with stairs carved in them. */
    42: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'stairs',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-second, the convent built down those cliffs in ledges of garden, and nowhere but where the sea is under it. */
    43: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-third, those cliffs come out to through a wood, a town or the nave of a cathedral, and never over open ground. */
    44: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-fourth, the land climbs away behind those cliffs, so the sea is in sight from well within what stands there. */
    45: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-fifth, a drift setting off down the streets the player knows, and coming home by them. */
    46: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        climates: 'country',
        homeStreets: { leaving: 12, returning: 9, radius: 8 },
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-sixth, the bed of the sea has canyons, holes and stacks of rock on it, no two stretches alike. */
    47: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        homeStreets: { leaving: 12, returning: 9, radius: 8 },
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-seventh, an old town of narrow lanes stands between the city and the church. */
    48: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        homeStreets: { leaving: 12, returning: 9, radius: 8 },
        start: aheadOfTheBedroom,
        blindWays: shortBlindWays,
    },
    /** As the forty-eighth, the streets of the estate all join up, and the front door of home opens straight onto one. */
    49: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        joinedStreets: true,
        homeStreets: { leaving: 12, returning: 9, radius: 8 },
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the forty-ninth, some of the plots between those streets are buildings anyone may walk into, and out of again on the next. */
    50: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        joinedStreets: true,
        villaBuildings: true,
        homeStreets: { leaving: 12, returning: 9, radius: 8 },
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fiftieth, one railway runs the whole length of the streets of home, and on under the ground where they end. */
    51: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 8 },
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-first, La Florida on its hill: the house near the top, the avenue and the railway on the flat at the foot. */
    52: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'out',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-second, the same hill under La Florida on the way back: the streets climb to the front door the dream ends at. */
    53: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'country',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-third, and nobody steps from one sky straight under another: a building or a wood lies between the two. */
    54: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-fourth, and behind the lines of the metro some passages run on from one station to the next. */
    55: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-fifth, and roads on viaducts, one over another, out of the city and the megastructure. */
    56: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        viaducts: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-sixth, and an airport at night, with its field. */
    57: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        viaducts: true,
        airport: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-seventh, its airport as wide as a real one, with room on it for an airliner. */
    58: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        viaducts: true,
        airport: true,
        wideField: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-eighth, and depots in the metro, where its trains are left. */
    59: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        depots: true,
        viaducts: true,
        airport: true,
        wideField: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the fifty-ninth, with the halls before the gates of the airport, and stations of the metro as they are built now. */
    60: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        depots: true,
        viaducts: true,
        airport: true,
        wideField: true,
        departures: true,
        modernStations: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the sixtieth, and long crossings out over the gulfs of the megastructure. */
    61: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        depots: true,
        viaducts: true,
        airport: true,
        wideField: true,
        departures: true,
        modernStations: true,
        causeways: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the sixty-first, each beach ending at its headlands, by a way back inland, and the sea further into a custom dream. */
    62: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        depots: true,
        viaducts: true,
        airport: true,
        wideField: true,
        departures: true,
        modernStations: true,
        causeways: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        headlands: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
    /** As the sixty-second, and a dream that sets off from home comes through every place there is, each after one it could lie beside. */
    63: {
        length: [210, 250],
        families: 'every',
        blend: 2.5,
        stepLength: 12,
        asWalked: true,
        skyLines: 'lanes',
        comesToGround: true,
        skySwells: true,
        kindredBands: true,
        hallways: 'house',
        fairHalls: true,
        factories: true,
        openWorks: true,
        wideYards: true,
        keepsLevels: true,
        mixedDistricts: true,
        courts: true,
        outposts: true,
        loneHalls: true,
        homes: true,
        rainWithoutTenements: true,
        yards: true,
        farmhouses: true,
        hotelRuns: true,
        machineHalls: true,
        longAisles: true,
        shutGardens: true,
        metro: true,
        longPassages: true,
        depots: true,
        viaducts: true,
        airport: true,
        wideField: true,
        departures: true,
        modernStations: true,
        causeways: true,
        railways: true,
        circulation: true,
        cliffs: true,
        oldTown: true,
        coast: 'deep',
        inlets: true,
        unveils: 'gardens',
        arrivals: ['wood', 'town', 'nave'],
        climbs: true,
        headlands: true,
        oneSea: true,
        tideSpurs: true,
        seaForms: true,
        climates: 'passages',
        joinedStreets: true,
        villaBuildings: true,
        longRailway: true,
        everyPlace: { length: [242, 288] },
        homeStreets: { leaving: 12, returning: 9, radius: 10 },
        homeHill: 'bothWays',
        start: roundTheHouse,
        blindWays: shortBlindWays,
    },
} as const satisfies Record<number, JourneyShape>;

export type JourneyEdition = keyof typeof journeyEditions;

/** How the ways over the clouds run on in worlds planned by `edition`, or undefined where they run any way. */
export const skyLinesOf = (edition: JourneyEdition): 'rooms' | 'lanes' | undefined => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.skyLines;
};

/** Whether the ways over the clouds of worlds planned by `edition` always end on the ground, or under it. */
export const comesToGround = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.comesToGround === true;
};

/** Whether the ways over the clouds of worlds planned by `edition` climb and fall in long gentle slopes, none ending in the air. */
export const laysSkySwells = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.skySwells === true;
};

/** Whether the dead ends of worlds planned by `edition` end in the rooms built to be strange. */
export const endsInWonder = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.blindWays.wondrous === true;
};

/** Whether unrelated indoor places meet through a relative of both in worlds planned by `edition`. */
export const laysKindredBands = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.kindredBands === true;
};

/**
 * The door of the player's home that the hallway into worlds planned by `edition` sets off from; undefined where they
 * start and end in no hallway.
 */
export const hallwaysFrom = (edition: JourneyEdition): HomeDoor | undefined => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.hallways;
};

/** Whether nobody is let into the gardens of the estate on the hill in worlds planned by `edition` (`hillEstate.ts`). */
export const shutsGardens = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.shutGardens === true;
};

/** Whether the fairs of worlds planned by `edition` have halls standing in them. */
export const laysFairHalls = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.fairHalls === true;
};

/** Whether worlds planned by `edition` have factories in their burning yards and yards in their works. */
export const laysFactories = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.factories === true;
};

/** Whether the works of worlds planned by `edition` have yards all through them, and a custom dream's works the burning yards too. */
export const laysOpenWorks = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.openWorks === true;
};

/** Whether some yards of the works of worlds planned by `edition` lie open over the whole of their precinct. */
export const laysWideYards = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.wideYards === true;
};

/** Whether the spurs of rock across the beaches of worlds planned by `edition` reach out past the lowest tide. */
export const laysTideSpurs = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.tideSpurs === true;
};

/** Whether great shapes are laid on the bed of the sea in worlds planned by `edition` (`seaForms.ts`). */
export const laysSeaForms = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.seaForms === true;
};

/** What worlds planned by `edition` lay between open places that do not belong under one sky, or undefined where nothing. */
export const climatesOf = (edition: JourneyEdition): Climates | undefined => {
    const { climates }: JourneyShape = journeyEditions[edition];
    return climates;
};

/** Whether whatever is open to the sky in worlds planned by `edition` lies on the ground, and the deep places under it. */
export const keepsLevels = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.keepsLevels === true;
};

/** Whether the sea lies at one level in every bay of worlds planned by `edition`, the land coming down to it. */
export const hasOneSea = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.oneSea === true;
};

/** Whether worlds planned by `edition` have buildings behind their streets, and the other places that stand in one another. */
export const laysMixedDistricts = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.mixedDistricts === true;
};

/** Whether the buildings of worlds planned by `edition` have courts open to the sky in the middle of them. */
export const laysCourts = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.courts === true;
};

/** Whether great buildings stand by themselves out in the snow and the desert of worlds planned by `edition`. */
export const laysOutposts = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.outposts === true;
};

/** Whether the halls of stone in the desert of worlds planned by `edition` stand a long way apart. */
export const laysLoneHalls = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.loneHalls === true;
};

/** Whether worlds planned by `edition` have flats in their streets, houses between their back gardens, and what else came with them. */
export const laysHomes = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.homes === true;
};

/** Whether the blocks of the neon rain in worlds planned by `edition` have old flats in them, from another kind of city. */
export const laysTenementsInTheRain = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.homes === true && shape.rainWithoutTenements !== true;
};

/** Whether the car parks, clubs, stores and sewers of worlds planned by `edition` come out under the sky here and there. */
export const laysYards = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.yards === true;
};

/** Whether houses stand in the corn of worlds planned by `edition`, and some of their great buildings have courts of more than one kind. */
export const laysFarmhouses = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.farmhouses === true;
};

/** Whether wings of the hotels of worlds planned by `edition` are one corridor, or one lobby, from end to end. */
export const laysHotelRuns = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.hotelRuns === true;
};

/** Whether blocks of machines stand in the megastructure and the neon rain of worlds planned by `edition`. */
export const laysMachineHalls = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.machineHalls === true;
};

/** Whether wings of the mainframe of worlds planned by `edition` are one hall of machines from end to end. */
export const laysLongAisles = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.longAisles === true;
};

/** Whether a railway runs through the estate on the hill in worlds planned by `edition` (`hillEstate.ts`). */
export const laysRailways = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.railways === true;
};

/** Whether each built place of worlds planned by `edition` has a plan of its own for its ways (`circulation.ts`). */
export const laysCirculation = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.circulation === true;
};

/** Whether the metro runs under the city in worlds planned by `edition`. */
export const laysMetro = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.metro === true;
};

/** Whether passages on foot run on from station to station behind the metro's lines in worlds planned by `edition`. */
export const laysLongPassages = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.longPassages === true;
};

/** Whether some floors of the metro are a depot in worlds planned by `edition`. */
export const laysDepots = (edition: JourneyEdition): boolean => {
    const { depots }: JourneyShape = journeyEditions[edition];
    return depots === true;
};

/** Whether roads on viaducts run between the places of worlds planned by `edition`. */
export const laysViaducts = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.viaducts === true;
};

/** Whether an airport stands in worlds planned by `edition`. */
export const laysAirport = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.airport === true;
};

/** Whether the field of the airport is as wide as a real one in worlds planned by `edition`. */
export const laysWideField = (edition: JourneyEdition): boolean => {
    const { wideField }: JourneyShape = journeyEditions[edition];
    return wideField === true;
};

/** Whether the airport has check-in and security before its gates in worlds planned by `edition`. */
export const laysDepartures = (edition: JourneyEdition): boolean => {
    const { departures }: JourneyShape = journeyEditions[edition];
    return departures === true;
};

/** Whether some floors of the metro were built lately in worlds planned by `edition`. */
export const laysModernStations = (edition: JourneyEdition): boolean => {
    const { modernStations }: JourneyShape = journeyEditions[edition];
    return modernStations === true;
};

/** Whether long crossings run through the megastructure in worlds planned by `edition`. */
export const laysCauseways = (edition: JourneyEdition): boolean => {
    const { causeways }: JourneyShape = journeyEditions[edition];
    return causeways === true;
};

/** Whether a convent stands on the cliffs in worlds planned by `edition`. */
export const laysCliffs = (edition: JourneyEdition): boolean => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.cliffs === true;
};

/** Whether there is an old town in worlds planned by `edition`. */
export const laysOldTown = (edition: JourneyEdition): boolean => {
    const { oldTown }: JourneyShape = journeyEditions[edition];
    return oldTown === true;
};

/** Whether the streets of the estate on the hill all join up in worlds planned by `edition` (`streetNetwork.ts`). */
export const joinsStreets = (edition: JourneyEdition): boolean => {
    const { joinedStreets }: JourneyShape = journeyEditions[edition];
    return joinedStreets === true;
};

/** Which of the streets of home lie on a hill in worlds planned by `edition` (`homeHill.ts`), or undefined where neither do. */
export const homeHillOf = (edition: JourneyEdition): JourneyShape['homeHill'] => {
    const { homeHill }: JourneyShape = journeyEditions[edition];
    return homeHill;
};

/** Whether there are buildings to walk into among the houses of the estate in worlds planned by `edition` (`villaBuildings.ts`). */
export const laysVillaBuildings = (edition: JourneyEdition): boolean => {
    const { villaBuildings }: JourneyShape = journeyEditions[edition];
    return villaBuildings === true;
};

/** Whether the streets of home have one long railway that leads on, in worlds planned by `edition` (`homeRailway.ts`). */
export const laysLongRailway = (edition: JourneyEdition): boolean => {
    const { longRailway }: JourneyShape = journeyEditions[edition];
    return longRailway === true;
};

/** The sea beside worlds planned by `edition`, by how its bed goes down; the latest where they have none. */
export const seaProfileOf = (edition: JourneyEdition): SeaProfile => {
    const shape: JourneyShape = journeyEditions[edition];
    return shape.coast ?? 'deep';
};

/** Which of the ways bays can lie unveils the sea in views alone, and which in shores too. */
const unveiledLies = {
    views: 'Unveiled',
    shores: 'Enclosed',
    paths: 'Winding',
    stairs: 'Carved',
    gardens: 'Hanging',
} as const;

/** Whether the convent stands on a cliff of its own, in gardens one under another, and nowhere else. */
const hangsGardens = (edition: JourneyEdition): boolean => {
    const { unveils }: JourneyShape = journeyEditions[edition];
    return unveils === 'gardens';
};

/** Whether the land climbs away behind the convent's cliff in worlds planned by `edition`. */
export const climbsFromCliffs = (edition: JourneyEdition): boolean => {
    const { climbs }: JourneyShape = journeyEditions[edition];
    return climbs === true;
};

/** The edition new worlds are planned by. */
export const latestJourney: JourneyEdition = 63;

export const isJourneyEdition = (value: unknown): value is JourneyEdition =>
    typeof value === 'number' && value in journeyEditions;

/**
 * The edition each world's journey is laid by, by seed, as its layout said when it was opened; any other
 * seed is laid by the latest. One world is walked at a time, so the seed alone says which.
 */
const editions = new Map<number, JourneyEdition>();

export const useJourneyEdition = (seed: number, edition: JourneyEdition): void => {
    if (edition === latestJourney) editions.delete(seed);
    else editions.set(seed, edition);
};

export const journeyEditionOf = (seed: number): JourneyEdition => editions.get(seed) ?? latestJourney;

/** The worlds that are no walk of their own: previews, and the ground beyond the walls of the curated world. */
const streetless = new Set<number>();

/** Says whether the world of `seed` is a walk of its own, which may set off down the streets of home. */
export const useHomeStreets = (seed: number, isWalk: boolean): void => {
    if (isWalk) streetless.delete(seed);
    else streetless.add(seed);
};

/** Whether the walk of a world sets off down the streets of home and comes back by them. */
export const hasHomeStreets = (seed: number): boolean => {
    const { homeStreets }: JourneyShape = journeyEditions[journeyEditionOf(seed)];
    const dream = dreamOf(seed);
    if (!homeStreets || streetless.has(seed) || dream.kind !== 'preset') return false;

    return worldPreset(dream.preset).homeStreets === true;
};

/**
 * A stretch the dreamer chose as they neared it: its family, and how much likelier each of its themes is
 * than the family's own odds make it.
 */
export type DreamtStretch = { family: FamilyId; themes?: Partial<Record<ZoneId, number>> };

/** Whether the walk of a world comes through every place there is, one after the other (`placeOrder.ts`). */
export const dealsPlaces = (seed: number): boolean => {
    const { everyPlace }: JourneyShape = journeyEditions[journeyEditionOf(seed)];
    return !!everyPlace && hasHomeStreets(seed);
};

/** The stretches each world's dreamer has chosen so far, by seed, after the first, with a key that names them. */
const dreamtStretches = new Map<number, { stretches: DreamtStretch[]; key: string }>();

/** Lays the journey of the world of `seed` through the stretches its dreamer has chosen so far. */
export const useDreamtStretches = (seed: number, stretches: readonly DreamtStretch[]): void => {
    if (!stretches.length) dreamtStretches.delete(seed);
    else dreamtStretches.set(seed, { stretches: [...stretches], key: String(hash(JSON.stringify(stretches))) });
};

const dreamtOf = (seed: number): DreamtStretch[] => dreamtStretches.get(seed)?.stretches ?? [];

/**
 * The rules a world is laid by besides its seed. Each thread keeps its own, so a worker has to be told them before it draws
 * anything of that world, or it lays its streets and its land by those of a new Drift.
 */
export type WorldRules = { edition: JourneyEdition; dream: RuledDream; isWalk: boolean; stretches: DreamtStretch[] };

export const worldRulesOf = (seed: number): WorldRules => ({
    edition: journeyEditionOf(seed),
    dream: dreamOf(seed),
    isWalk: !streetless.has(seed),
    stretches: dreamtOf(seed),
});

export const useWorldRules = (seed: number, { edition, dream, isWalk, stretches }: WorldRules): void => {
    useJourneyEdition(seed, edition);
    useDream(seed, dream);
    useHomeStreets(seed, isWalk);
    useDreamtStretches(seed, stretches);
};

/**
 * A key for caches of anything worked out from a world's seed and its journey: the seed, with the edition
 * of its journey, its dream and the stretches its dreamer chose, so worlds of one seed laid by different
 * rules, or walked differently, never share what they work out.
 */
export const worldKey = (seed: number): string =>
    `${seed}/${journeyEditionOf(seed)}/${dreamKey(dreamOf(seed))}/${dreamtStretches.get(seed)?.key ?? ''}${streetless.has(seed) ? '/away' : ''}`;

/** A point along the band's middle line, `along` chunks from the bedroom, and the way it runs there. */
type SpineSample = { x: number; z: number; along: number; tangent: Vec2 };

/** A chunk in the world: how far along the band it lies, and the dead end it belongs to, if any. */
export type Place = { along: number; deadEnd?: number; terminus?: boolean };

/**
 * A blind way off the band: its rooms, from the one behind its door to its last; the edge of its door;
 * the room of the band that door opens from; and whether its last room glimpses a theme from up ahead.
 */
export type DeadEnd = {
    chunks: ChunkCoordinates[];
    entrance: string;
    from: ChunkCoordinates;
    terminus: ChunkCoordinates;
    glimpse: boolean;
};

/**
 * One stretch of the band, in order from the bedroom: the themes its districts take and the pockets they
 * slip in, and the family it counts as. A preset's stretches are whole families. A custom dream's are one
 * zone each, counted as the family that holds it most, and may ask every room of the zone for one archetype.
 */
export type Stretch = { family: FamilyId; zones: ZoneOdds; pockets: ZoneOdds; archetype?: ArchetypeId };

/**
 * The streets of the estate on the hill a walk sets off down and comes home by (`hillEstate.ts`), as where along the band the
 * first end and the last begin, in chunks. The stretches of its families share what lies between.
 */
type HomeStreets = { leavesAt: number; returnsFrom: number };

export type JourneyPlan = {
    edition: JourneyEdition;
    length: number;
    stretches: Stretch[];
    /** Where along the band each of the stretches begins, and where the last ends, in chunks. */
    borders: number[];
    /** The places of each stretch, in order, where the walk comes through every one there is. */
    dealt?: DealtStretch[];
    spine: SpineSample[];
    /** Every chunk of the world, by key: the band and its dead ends. Any other chunk lies outside. */
    places: Map<string, Place>;
    deadEnds: DeadEnd[];
    /** The edges of the dead ends' doors. */
    entrances: Set<string>;
    /** Where the sea runs along the band, if it does. */
    bays?: Bays;
    homeStreets?: HomeStreets;
};

const spineStep = 0.25;

/** Families that share a theme, other than the back-of-house and the dream, belong next to each other. */
const affinity = (a: FamilyId, b: FamilyId): number => {
    const own = (id: FamilyId) => {
        const { zones: districts, pockets } = regionConfig.families[id];
        return new Set([...Object.keys(districts), ...Object.keys(pockets)]);
    };
    const ignored = new Set<string>([
        ...transitionConfig.connective,
        ...journeyConfig.leaksAnywhere,
        ...journeyConfig.latecomers,
    ]);
    const theirs = own(b);
    return [...own(a)].filter((zone) => !ignored.has(zone) && theirs.has(zone)).length;
};

/**
 * Whether a walk on from `from` could still pass through every family `left`, by the relatives each has
 * (`ties`): they must hang together, and no more than one of them may be a dead end, the walk's last.
 */
const couldWalkThrough = (from: FamilyId, left: FamilyId[], ties: Map<FamilyId, Set<FamilyId>>): boolean => {
    const group = new Set([from, ...left]);
    const tiesWithin = (id: FamilyId) => [...(ties.get(id) ?? [])].filter((other) => group.has(other));
    if (left.filter((id) => tiesWithin(id).length < 2).length > 1) return false;

    const reached = new Set([from]);
    const queue = [from];
    while (queue.length) {
        for (const id of tiesWithin(queue.pop() as FamilyId)) {
            if (reached.has(id)) continue;

            reached.add(id);
            queue.push(id);
        }
    }
    return reached.size === group.size;
};

/**
 * What a walk through families weighs: the families it may take, how many, each one's weight, and whether a
 * family next keeps every family left walkable, where a journey of every family asks it.
 */
type FamilyTies = {
    all: FamilyId[];
    wanted: number;
    weightOf: (id: FamilyId) => number;
    keepsTheRest: (id: FamilyId, left: FamilyId[]) => boolean;
};

/** What `familyTies` worked out, by preset and count of families. */
const tiesOf = new WeakMap<WorldPreset, Map<number | 'every', FamilyTies>>();

const familyTies = (preset: WorldPreset, count: number | 'every'): FamilyTies => {
    const known = tiesOf.get(preset)?.get(count);
    if (known) return known;

    const all = typedKeys(regionConfig.families).filter((id) => (preset.families[id] ?? 0) > 0);
    const ties = new Map(
        all.map((id) => [
            id,
            new Set(all.filter((other) => other !== id && (preset.strangers || affinity(id, other) > 0))),
        ]),
    );
    const others = (id: FamilyId, among: FamilyId[]) => among.filter((other) => other !== id);
    const pruned = count === 'every' && couldWalkThrough(preset.start, others(preset.start, all), ties);
    const worked: FamilyTies = {
        all,
        wanted: count === 'every' ? all.length : Math.min(count, all.length),
        weightOf: (id: FamilyId) => regionConfig.families[id].weight * (preset.families[id] ?? 0),
        keepsTheRest: (id: FamilyId, left: FamilyId[]) => !pruned || couldWalkThrough(id, others(id, left), ties),
    };
    const byCount = tiesOf.get(preset) ?? new Map();
    byCount.set(count, worked);
    tiesOf.set(preset, byCount);
    return worked;
};

/** The odds of each family coming next after `order`: its weight, among the relatives of the last that keep the rest walkable. */
const nextOdds = (
    preset: WorldPreset,
    count: number | 'every',
    order: FamilyId[],
): Partial<Record<FamilyId, number>> => {
    const { all, weightOf, keepsTheRest } = familyTies(preset, count);
    const last = order[order.length - 1];
    const left = all.filter((id) => !order.includes(id));
    return Object.fromEntries(
        left
            .filter((id) => keepsTheRest(id, left))
            .map((id) => [id, weightOf(id) * (preset.strangers ? 1 : affinity(last, id))])
            .filter(([, weight]) => (weight as number) > 0),
    );
};

/**
 * The families of themes along the band, in order: the preset's first (the baths, in most dreams), then
 * the families the dreamer chose, `chosen`, then each a relative of the one before, so one gives way to the
 * next through the themes they share. Only the preset's families come up, each drawn by its weight, times
 * the preset's multiplier, among the relatives left; where a draw leaves no relative for the next, another
 * is tried, and only where no chain of relatives runs long enough do unrelated families carry on from the
 * longest. A journey of every family draws only a family from which all those left can still be walked,
 * where any chain could walk them all. A preset of few families has as many on its journey as it holds,
 * each lasting longer; a preset of strangers draws every family after the first by its weight alone. The
 * families after those chosen are drawn on a stream of their own, unless the dreamer chose as the rules would.
 */
const chooseFamilies = (
    seed: number,
    preset: WorldPreset,
    count: number | 'every',
    chosen: readonly FamilyId[] = [],
): FamilyId[] => {
    const ruled = chosen.length ? chooseFamilies(seed, preset, count) : undefined;
    const asRuled = !ruled || chosen.every((id, index) => ruled[index + 1] === id);
    if (ruled && asRuled) return ruled;

    const random = new SeededRandom(hash(seed, 'journey', 'families', ...chosen));
    const { all, wanted, weightOf } = familyTies(preset, count);
    let longest: FamilyId[] = [];
    const extend = (order: FamilyId[]): FamilyId[] | undefined => {
        if (order.length > longest.length) longest = order;
        if (order.length >= wanted) return order;
        const related = nextOdds(preset, count, order);
        while (Object.keys(related).length) {
            const next = random.weighted(related);
            const chain = extend([...order, next]);
            if (chain) return chain;
            delete related[next];
        }
        return undefined;
    };
    const order = extend([preset.start, ...chosen.filter((id) => all.includes(id))]) ?? [...longest];
    while (order.length < wanted) {
        const left = all.filter((id) => !order.includes(id));
        const odds = Object.fromEntries(left.map((id) => [id, weightOf(id)]));
        order.push(random.weighted(odds as Partial<Record<FamilyId, number>>));
    }
    return order;
};

/** The places that came later than the rest, and whether worlds planned by an edition have each. */
const cameLater: Partial<Record<ZoneId, (edition: JourneyEdition) => boolean>> = {
    metro: laysMetro,
    cliffTerraces: laysCliffs,
    oldTown: laysOldTown,
    viaduct: laysViaducts,
    airport: laysAirport,
};

/** The odds of the places worlds planned by `edition` have. */
const laidIn = (odds: ZoneOdds, edition: JourneyEdition): ZoneOdds =>
    Object.fromEntries(typedEntries(odds).filter(([zone]) => cameLater[zone]?.(edition) ?? true));

/** The districts and pockets of a family in worlds planned by `edition`. */
export const familyThemes = (id: FamilyId, edition: JourneyEdition): { zones: ZoneOdds; pockets: ZoneOdds } => {
    const { zones: districts, pockets } = regionConfig.families[id];
    return { zones: laidIn(districts, edition), pockets: laidIn(pockets, edition) };
};

/** A family's stretch, its themes each made likelier by `themes`, as a dreamer may have chosen. */
const familyStretch = (
    id: FamilyId,
    edition: JourneyEdition,
    themes: Partial<Record<ZoneId, number>> = {},
): Stretch => {
    const { zones: districts, pockets } = familyThemes(id, edition);
    const leaned = Object.fromEntries(
        typedEntries(districts).map(([zone, weight]) => [zone, (weight ?? 0) * (themes[zone] ?? 1)]),
    );
    return { family: id, zones: Object.keys(themes).length ? leaned : districts, pockets };
};

/** The family whose districts hold a zone most, by its share of them. */
export const homeFamily = (zone: ZoneId): FamilyId => {
    const share = (id: FamilyId) => {
        const districts: ZoneOdds = regionConfig.families[id].zones;
        const total = Object.values(districts).reduce((sum: number, weight) => sum + (weight ?? 0), 0);
        return (districts[zone] ?? 0) / total;
    };
    return typedKeys(regionConfig.families).reduce((best, id) => (share(id) > share(best) ? id : best));
};

/**
 * A custom dream's step: its zone, with whatever else is part of the same place in worlds planned by an `edition` that
 * has it whole, as much of each as their family holds, and no pockets of anything else.
 */
const stepStretch = ({ zone, archetype }: DreamStep, edition: JourneyEdition): Stretch => {
    const family = homeFamily(zone);
    if (archetype) return { family, zones: { [zone]: 1 }, pockets: {}, archetype };

    const odds: ZoneOdds = regionConfig.families[family].zones;
    const parts = laysOpenWorks(edition) ? typedEntries(odds).filter(([other]) => zones[other].partOf === zone) : [];
    return {
        family,
        zones: parts.length ? { [zone]: odds[zone], ...Object.fromEntries(parts) } : { [zone]: 1 },
        pockets: {},
    };
};

/** The straight line the band winds about, out from the bedroom, of length 1. */
export const bandHeading = (seed: number): Vec2 => {
    const turn = (hashUnit(seed, 'journey', 'heading') * 2 - 1) * journeyConfig.headingSpread;
    const [doorX, doorZ] = outwardOf[bedroomConfig.door.side];
    return [doorX * Math.cos(turn) - doorZ * Math.sin(turn), doorX * Math.sin(turn) + doorZ * Math.cos(turn)];
};

/** How far the band's middle line lies to the left of its heading `along` it, in chunks: it winds from side to side. */
export const bandOffsetAt = (seed: number, along: number): number => {
    const { amplitude, wavelength, straightFor } = journeyConfig.meander;
    return (
        amplitude *
        valueNoise(along / wavelength, 0.5, hash(seed, 'journey', 'meander')) *
        smoothstep(0, straightFor, along)
    );
};

const laySpine = (seed: number, length: number): SpineSample[] => {
    const heading = bandHeading(seed);
    const normal: Vec2 = [-heading[1], heading[0]];
    const origin: Vec2 = [bedroomConfig.chunk.x + 0.5, bedroomConfig.chunk.z + 0.5];
    const at = (along: number): Vec2 => [
        origin[0] + heading[0] * along + normal[0] * bandOffsetAt(seed, along),
        origin[1] + heading[1] * along + normal[1] * bandOffsetAt(seed, along),
    ];
    const samples: SpineSample[] = [];
    for (let along = 0; along <= length + 1e-6; along += spineStep) {
        const [x, z] = at(along);
        const [aheadX, aheadZ] = at(along + spineStep);
        const run = Math.hypot(aheadX - x, aheadZ - z) || 1;
        samples.push({ x, z, along, tangent: [(aheadX - x) / run, (aheadZ - z) / run] });
    }
    return samples;
};

/** The point of the band's middle line nearest `(x, z)`, in chunk units. */
const nearestSample = (spine: SpineSample[], x: number, z: number): SpineSample => {
    let best = spine[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const sample of spine) {
        const distance = (sample.x - x) ** 2 + (sample.z - z) ** 2;
        if (distance < bestDistance) {
            bestDistance = distance;
            best = sample;
        }
    }
    return best;
};

/**
 * Half the band's width at `along`, in chunks. It never narrows on the streets of home, whose side streets lie far apart: a
 * street that ran off its side before the first of them would lead nowhere.
 */
export const bandHalfWidthAt = (seed: number, along: number): number => {
    const { base, swing, wavelength, least } = journeyConfig.halfWidth;
    const width = Math.max(least, base + swing * valueNoise(along / wavelength, 0.5, hash(seed, 'journey', 'width')));
    const streets = homeStreetsAlong(seed, walkLength(seed));
    if (streets && along < streets.returnsFrom && joinsStreets(journeyEditionOf(seed))) {
        const { halfWidth, narrows } = journeyConfig.ways;
        const narrowed = smoothstep(...narrows, along - streets.leavesAt);
        return Math.max(width, lerp(halfWidth, width, narrowed));
    }
    return streets && (along < streets.leavesAt || along >= streets.returnsFrom) ? Math.max(width, base) : width;
};

/** No blind way hangs off the coast's side this close to a bay, in chunks: the sea lies there. */
const clearOfBays = 5;

/** The blind ways hanging off the band, each grown outwards from a room on its edge. */
const growDeadEnds = (
    seed: number,
    { spacing, from, before, reach, turnChance, chamberChance, glimpseChance }: BlindWays,
    length: number,
    spine: SpineSample[],
    places: Map<string, Place>,
    bays?: Bays,
): DeadEnd[] => {
    const random = new SeededRandom(hash(seed, 'journey', 'dead ends'));
    const deadEnds: DeadEnd[] = [];
    const step = (chunk: ChunkCoordinates, [dx, dz]: Vec2): ChunkCoordinates => ({ x: chunk.x + dx, z: chunk.z + dz });
    // A dead end keeps to itself: never on the band, nor beside another dead end.
    const free = (chunk: ChunkCoordinates, index: number) =>
        !places.has(chunkKey(chunk)) &&
        sides.every((side) => {
            const deadEnd = places.get(chunkKey(neighborOf(chunk, side)))?.deadEnd;
            return deadEnd === undefined || deadEnd === index;
        });

    for (
        let along = from + random.range(0, spacing);
        along < length - before;
        along += spacing * random.range(0.7, 1.3)
    ) {
        const index = deadEnds.length;
        const sample = spine[Math.round(along / spineStep)];
        const outwards = random.chance(0.5) ? 1 : -1;
        const [nx, nz] = [-sample.tangent[1] * outwards, sample.tangent[0] * outwards];
        const direction: Vec2 = Math.abs(nx) > Math.abs(nz) ? [Math.sign(nx), 0] : [0, Math.sign(nz)];

        let first = { x: Math.floor(sample.x), z: Math.floor(sample.z) };
        for (
            let guard = 0;
            guard < 40 && places.get(chunkKey(first))?.deadEnd === undefined && places.has(chunkKey(first));
            guard++
        )
            first = step(first, direction);
        const behind = step(first, [-direction[0], -direction[1]]);
        const opensFrom = places.get(chunkKey(behind));
        if (!opensFrom || opensFrom.deadEnd !== undefined || !free(first, index)) continue;
        if (
            bays?.side === outwards &&
            bays.bays.some((bay) => along > bay.from - clearOfBays && along < bay.to + clearOfBays)
        )
            continue;

        const chunks = [first];
        const claim = (chunk: ChunkCoordinates) => {
            chunks.push(chunk);
            places.set(chunkKey(chunk), { along: sample.along, deadEnd: index });
        };
        places.set(chunkKey(first), { along: sample.along, deadEnd: index });
        let heading = direction;
        let turned = false;
        const depth = random.integer(reach[0], reach[1]);
        for (let room = 1; room < depth; room++) {
            if (!turned && random.chance(turnChance)) {
                const side = random.chance(0.5) ? 1 : -1;
                heading = [-heading[1] * side, heading[0] * side];
                turned = true;
            }
            const next = step(chunks[chunks.length - 1], heading);
            if (!free(next, index)) break;
            claim(next);
        }
        if (random.chance(chamberChance)) {
            const last = chunks[chunks.length - 1];
            const side = random.chance(0.5) ? 1 : -1;
            const across: Vec2 = [-heading[1] * side, heading[0] * side];
            const chamber = [step(last, across), step(last, heading), step(step(last, heading), across)];
            if (chamber.every((chunk) => free(chunk, index))) for (const chunk of chamber) claim(chunk);
        }
        const terminus = chunks[chunks.length - 1];
        places.set(chunkKey(terminus), { along: sample.along, deadEnd: index, terminus: true });
        deadEnds.push({
            chunks,
            entrance: edgeKey(behind, sideToward(behind, first)),
            from: behind,
            terminus,
            glimpse: random.chance(glimpseChance),
        });
    }
    return deadEnds;
};

/** The lie of a journey, which the families along it never change: its length, its band and its dead ends. */
type JourneyShapeLaid = Pick<
    JourneyPlan,
    'length' | 'spine' | 'places' | 'deadEnds' | 'entrances' | 'bays' | 'homeStreets'
>;

/** How long the walk of a world is, in chunks along its band. */
const walkLength = (seed: number): number => {
    const { length, stepLength, homeStreets, everyPlace }: JourneyShape = journeyEditions[journeyEditionOf(seed)];
    const dream = dreamOf(seed);
    if (dream.kind === 'custom') return dream.steps.length * stepLength;

    const [shortest, longest] = dealsPlaces(seed) && everyPlace ? everyPlace.length : length;
    const drifts = shortest + hashUnit(seed, 'journey', 'length') * (longest - shortest);
    return hasHomeStreets(seed) && homeStreets ? drifts + homeStreets.leaving + homeStreets.returning : drifts;
};

/** Where the streets of home lie along a walk `length` long, in a world that has them. */
const homeStreetsAlong = (seed: number, length: number): HomeStreets | undefined => {
    const { homeStreets }: JourneyShape = journeyEditions[journeyEditionOf(seed)];
    if (!homeStreets || !hasHomeStreets(seed)) return undefined;

    return { leavesAt: homeStreets.leaving, returnsFrom: length - homeStreets.returning };
};

const layShape = (seed: number, edition: JourneyEdition): JourneyShapeLaid => {
    const {
        start: opening,
        stepLength,
        blindWays,
        coast,
        inlets,
        unveils,
        headlands,
        homeStreets,
    }: JourneyShape = journeyEditions[edition];
    const dream = dreamOf(seed);
    const streets = hasHomeStreets(seed) ? homeStreets : undefined;
    const start = streets ? { ...opening, radius: streets.radius } : opening;
    const length = walkLength(seed);
    const spine = laySpine(seed, length);
    const walk = dream.kind === 'custom' ? 'custom' : 'drift';
    const aloft = (dream.kind === 'custom' ? dream.steps : []).flatMap(({ zone }, step) =>
        zones[zone].aloft ? [{ from: step * stepLength, to: (step + 1) * stepLength }] : [],
    );
    const bays = coast
        ? layBays(
              seed,
              length,
              headlands
                  ? `${walk}Headlands`
                  : unveils
                    ? `${walk}${unveiledLies[unveils]}`
                    : inlets
                      ? `${walk}Inlets`
                      : walk,
              aloft,
              streets,
          )
        : undefined;
    const reach = journeyConfig.halfWidth.base + journeyConfig.halfWidth.swing + blindWays.reach[1] + 4;
    const xs = spine.map(({ x }) => x);
    const zs = spine.map(({ z }) => z);
    const places = new Map<string, Place>();
    const origin: Vec2 = [bedroomConfig.chunk.x + 0.5, bedroomConfig.chunk.z + 0.5];
    const [setOff] = spine;
    for (let x = Math.floor(Math.min(...xs) - reach); x <= Math.ceil(Math.max(...xs) + reach); x++) {
        for (let z = Math.floor(Math.min(...zs) - reach); z <= Math.ceil(Math.max(...zs) + reach); z++) {
            const [cx, cz] = [x + 0.5, z + 0.5];
            const nearest = nearestSample(spine, cx, cz);
            const behind = (origin[0] - cx) * setOff.tangent[0] + (origin[1] - cz) * setOff.tangent[1];
            const { tangent, along } = nearest;
            const across = (cz - nearest.z) * tangent[0] - (cx - nearest.x) * tangent[1];
            const half = bandHalfWidthAt(seed, along);
            const inside =
                behind <= start.behind &&
                (Math.hypot(nearest.x - cx, nearest.z - cz) <=
                    (bays && across * bays.side > 0 ? seawardWidthAt(bays, along, half) : half) ||
                    Math.hypot(origin[0] - cx, origin[1] - cz) <= start.radius);
            if (inside) places.set(chunkKey({ x, z }), { along });
        }
    }
    // No blind way opens off the streets of home: a wonder there would give the walk away.
    const ways = streets
        ? {
              ...blindWays,
              from: Math.max(blindWays.from, streets.leaving + 1),
              before: Math.max(blindWays.before, streets.returning + 1),
          }
        : blindWays;
    const deadEnds = growDeadEnds(seed, ways, length, spine, places, bays);
    const entrances = new Set(deadEnds.map(({ entrance }) => entrance));
    return {
        length,
        spine,
        places,
        deadEnds,
        entrances,
        ...(bays ? { bays } : {}),
        ...(streets ? { homeStreets: homeStreetsAlong(seed, length) } : {}),
    };
};

/** How many families a world's journey runs through, as `edition` lays it: a number, or every one. */
const familyCount = (seed: number, edition: JourneyEdition): number | 'every' => {
    const { families } = journeyEditions[edition];
    const roll = hashUnit(seed, 'journey', 'length');
    return families === 'every' ? families : Math.round(families[0] + roll * (families[1] - families[0]));
};

/**
 * The ground the places of a world are dealt over: between its streets of home, past the places to either side of their end, and by the
 * convents on its cliffs.
 */
const dealtGround = (seed: number, { length, homeStreets, bays }: JourneyShapeLaid): DealtGround => ({
    seed,
    from: (homeStreets?.leavesAt ?? 0) + placeOrderConfig.ways,
    to: homeStreets?.returnsFrom ?? length,
    held: (bays?.bays ?? [])
        .filter((_, bay) => bays?.kinds[bay] === 'hanging')
        .map(({ from, to }) => ({ from: from - conventGround.past, to: to + conventGround.past })),
    beaches: (bays?.bays ?? []).filter((_, bay) => bays && landsEndOf[bays.kinds[bay]] === 'beach'),
});

/** The families of a world's stretches, in order, as laid by `edition` and chosen so far by its dreamer. */
const familiesOf = (seed: number, edition: JourneyEdition, chosen: readonly DreamtStretch[]): FamilyId[] => {
    const dream = dreamOf(seed);
    if (dream.kind !== 'preset') return [];

    return chooseFamilies(
        seed,
        worldPreset(dream.preset),
        familyCount(seed, edition),
        chosen.map(({ family }) => family),
    );
};

const layJourney = (seed: number, edition: JourneyEdition, shape: JourneyShapeLaid): JourneyPlan => {
    const dream = dreamOf(seed);
    const dreamt = dreamtOf(seed);
    const dealt = dealsPlaces(seed) ? dealPlaces(dealtGround(seed, shape), dreamt) : undefined;
    const families = dealt ? dealt.map(({ family }) => family) : familiesOf(seed, edition, dreamt);
    const stretches =
        dream.kind === 'custom'
            ? dream.steps.map((step) => stepStretch(step, edition))
            : families.map((id, index) => familyStretch(id, edition, dreamt[index - 1]?.themes));
    const { leavesAt: from, returnsFrom: to } = shape.homeStreets ?? { leavesAt: 0, returnsFrom: shape.length };
    const borders = dealt
        ? [from, ...dealt.map(({ places }) => places[places.length - 1].to)]
        : [...stretches, undefined].map((_, index) => from + index * ((to - from) / stretches.length));
    return { edition, ...shape, stretches, borders, ...(dealt ? { dealt } : {}) };
};

const plans = new Map<string, JourneyPlan>();
const shapes = new Map<string, JourneyShapeLaid>();

/** A key for caches of whatever the shape of a world's journey decides, whichever stretches its dreamer chooses. */
export const shapeKeyOf = (seed: number): string =>
    `${seed}/${journeyEditionOf(seed)}/${dreamKey(dreamOf(seed))}/${hasHomeStreets(seed)}`;

/** The shape of a world's journey: pure, from the seed, the edition of the rules it is laid by and what its dreamer chose. */
export const journeyPlan = (seed: number): JourneyPlan => {
    const key = worldKey(seed);
    let plan = plans.get(key);
    if (!plan) {
        if (plans.size > 16) plans.clear();
        if (shapes.size > 16) shapes.clear();
        const edition = journeyEditionOf(seed);
        const shapeKey = shapeKeyOf(seed);
        const shape = shapes.get(shapeKey) ?? layShape(seed, edition);
        shapes.set(shapeKey, shape);
        plan = layJourney(seed, edition, shape);
        plans.set(key, plan);
    }
    return plan;
};

/**
 * The next stretch of a world's band its dreamer has not chosen yet: its index, and where along the band it
 * begins, in chunks. Undefined where nothing is left to choose, or the world's journey is not chosen as walked.
 */
export const nextStretch = (seed: number): { index: number; border: number } | undefined => {
    const shape: JourneyShape = journeyEditions[journeyEditionOf(seed)];
    if (!shape.asWalked || dreamOf(seed).kind !== 'preset') return undefined;

    const plan = journeyPlan(seed);
    const index = dreamtOf(seed).length + 1;
    if (index >= plan.stretches.length) return undefined;

    return { index, border: plan.borders[index] };
};

/** Whether the dreamer has turned the walk yet: chosen a stretch of a world's band that is not as the rules laid it. */
export const hasTurned = (seed: number): boolean => {
    const dream = dreamOf(seed);
    const chosen = dreamtOf(seed);
    if (dream.kind !== 'preset' || !chosen.length) return false;

    const ruled = dealsPlaces(seed)
        ? dealPlaces(dealtGround(seed, journeyPlan(seed))).map(({ family }) => family)
        : familiesOf(seed, journeyEditionOf(seed), []);
    return chosen.some(({ family, themes }, index) => !!themes || family !== ruled[index + 1]);
};

/**
 * The odds the rules give each family of coming at stretch `index` of a world's band, after those before it. Where
 * the walk `cameBy` one of the ways out of the streets of home, kin of that come the more readily.
 */
export const familyOddsAt = (seed: number, index: number, cameBy?: FamilyId): Partial<Record<FamilyId, number>> => {
    const dream = dreamOf(seed);
    if (dream.kind !== 'preset') return {};

    const plan = journeyPlan(seed);
    if (plan.dealt) return nextFamilies(dealtGround(seed, plan), plan.dealt.slice(0, index));

    const order = plan.stretches.slice(0, index).map(({ family }) => family);
    const odds = nextOdds(worldPreset(dream.preset), familyCount(seed, journeyEditionOf(seed)), order);
    if (!cameBy) return odds;

    const kin = typedEntries(odds).map(([id, weight = 0]) => [id, weight * affinity(cameBy, id)] as const);
    return kin.some(([, weight]) => weight > 0) ? Object.fromEntries(kin) : odds;
};

/** The chunk's place in the world, or undefined outside it. */
export const placeOf = (plan: JourneyPlan, coordinates: ChunkCoordinates): Place | undefined =>
    plan.places.get(chunkKey(coordinates));

/** Whether an edge is the door of a dead end. */
export const isDeadEndEntrance = (seed: number, key: string): boolean => journeyPlan(seed).entrances.has(key);

/** How far along the band a point lies, in chunks from the bedroom, by the nearest point of its middle line. */
export const alongAt = (seed: number, point: { x: number; z: number }): number =>
    nearestSample(journeyPlan(seed).spine, point.x, point.z).along;

/** The place on the middle line of the band nearest to a point, and which way the walk goes there. */
export const walkNear = (
    seed: number,
    point: { x: number; z: number },
): { at: { x: number; z: number }; towards: Vec2 } => {
    const { spine } = journeyPlan(seed);
    const at = nearestSample(spine, point.x, point.z);
    const index = spine.indexOf(at);
    const [before, after] = [spine[Math.max(0, index - 8)], spine[Math.min(spine.length - 1, index + 8)]];
    return { at: { x: at.x, z: at.z }, towards: [after.x - before.x, after.z - before.z] };
};

/** Whether a chunk lies on the streets of home, and whether the walk is `leaving` by them there or `returning`. */
export const homeStreetsAt = (seed: number, { x, z }: ChunkCoordinates): 'leaving' | 'returning' | undefined => {
    if (!hasHomeStreets(seed)) return undefined;

    const plan = journeyPlan(seed);
    if (!plan.homeStreets) return undefined;

    const along = placeOf(plan, { x, z })?.along ?? alongAt(seed, { x: x + 0.5, z: z + 0.5 });
    if (along < plan.homeStreets.leavesAt) return 'leaving';
    return along >= plan.homeStreets.returnsFrom ? 'returning' : undefined;
};

/**
 * How far from the end of a bay, in chunks along the band, and how many times as likely the convent on the cliff is beside one:
 * beside any, in walks laid before it had a cliff of its own, and since then beside that cliff and nowhere else.
 */
const seaside = { within: 1.5, times: 3, own: 14 } as const;

/** What the sea makes likelier of the places a district at `point` may take: the convent stands where there is sea under it. */
export const seasideThemes = (seed: number, point: { x: number; z: number }): Partial<Record<ZoneId, number>> => {
    const { bays } = journeyPlan(seed);
    const edition = journeyEditionOf(seed);
    if (!bays || !laysCliffs(edition)) return {};

    const along = alongAt(seed, point);
    const beside = bays.bays.findIndex(({ from, to }) => along > from - seaside.within && along < to + seaside.within);
    if (hangsGardens(edition)) return { cliffTerraces: bays.kinds[beside] === 'hanging' ? seaside.own : 0 };
    return beside >= 0 ? { cliffTerraces: seaside.times } : {};
};

/**
 * How far along the band a point lies and how far to the right of its middle line, both in chunks, looking the way
 * the walk goes.
 */
export const bandPointAt = (seed: number, { x, z }: { x: number; z: number }): { along: number; across: number } => {
    const nearest = nearestSample(journeyPlan(seed).spine, x, z);
    const [dx, dz] = [x - nearest.x, z - nearest.z];
    const [tx, tz] = nearest.tangent;
    return { along: nearest.along + dx * tx + dz * tz, across: dz * tx - dx * tz };
};

/** How far inland of its cliff the convent's ground runs, and past either end of the cliff's bay, in chunks. */
const conventGround = { inland: 3.2, past: 0.4 } as const;

/** Whether the ground at `point` is the convent's, whatever the walk holds there: it stands all along behind its own cliff. */
export const isConventGround = (seed: number, point: { x: number; z: number }): boolean => {
    const { bays } = journeyPlan(seed);
    if (!bays || !hangsGardens(journeyEditionOf(seed)) || dreamOf(seed).kind !== 'preset') return false;

    const { along, across } = bandPointAt(seed, point);
    const bay = bays.bays.findIndex(
        ({ from, to }) => along > from - conventGround.past && along < to + conventGround.past,
    );
    if (bays.kinds[bay] !== 'hanging') return false;

    const shore = seawardWidthAt(bays, along, bandHalfWidthAt(seed, along));
    return across * bays.side > shore - conventGround.inland;
};

/** What lies between the walk and the convent's cliff by a chunk; undefined away from such a cliff, and in walks that lay open terraces there. */
export const arrivalAt = (seed: number, { x, z }: ChunkCoordinates): Arrival | undefined => {
    const { bays } = journeyPlan(seed);
    const { arrivals }: JourneyShape = journeyEditions[journeyEditionOf(seed)];
    if (!bays || !arrivals) return undefined;

    const along = alongAt(seed, { x: x + 0.5, z: z + 0.5 });
    const bay = bays.bays.findIndex(({ from, to }) => along > from - seaside.within && along < to + seaside.within);
    return bays.kinds[bay] === 'hanging' ? arrivalIn(seed, arrivals, bays.bays[bay], along) : undefined;
};

/** The first room of the band on the way from a chunk straight to a point of the band's line, in chunks, if there is one. */
export const bandRoomToward = (
    plan: Pick<JourneyPlan, 'places'>,
    chunk: ChunkCoordinates,
    to: { x: number; z: number },
): ChunkCoordinates | undefined => {
    const [fromX, fromZ] = [chunk.x + 0.5, chunk.z + 0.5];
    const distance = Math.hypot(to.x - fromX, to.z - fromZ);
    for (let from = 0; from <= distance; from += 0.5) {
        const t = from / Math.max(distance, 0.5);
        const at = { x: Math.floor(lerp(fromX, to.x, t)), z: Math.floor(lerp(fromZ, to.z, t)) };
        const place = plan.places.get(chunkKey(at));
        if (place && place.deadEnd === undefined) return at;
    }
    return undefined;
};

/** The room of the band a chunk off it lies beside; the chunk itself where it is one. */
export const bandRoomBeside = (seed: number, chunk: ChunkCoordinates): ChunkCoordinates | undefined => {
    const plan = journeyPlan(seed);
    return bandRoomToward(plan, chunk, nearestSample(plan.spine, chunk.x + 0.5, chunk.z + 0.5));
};

/** The point of the band's middle line `along` it, in chunks, at its end past either end of it. */
export const middleAt = (seed: number, along: number): { x: number; z: number } => {
    const { spine } = journeyPlan(seed);
    return spine[clamp(Math.round(along / spineStep), 0, spine.length - 1)];
};

/** The way the band runs at a point, in chunks: the walk's way on there, on the floor plane. */
export const headingAt = (seed: number, point: { x: number; z: number }): Vec2 =>
    nearestSample(journeyPlan(seed).spine, point.x, point.z).tangent;

/**
 * How much the edge between two neighbouring chunks runs across the band's way on, from 0 (along the way,
 * between rooms side by side) to 1 (across it, between one room and the next on the way).
 */
export const forwardness = (seed: number, a: ChunkCoordinates, b: ChunkCoordinates): number => {
    const { tangent } = nearestSample(journeyPlan(seed).spine, (a.x + b.x) / 2 + 0.5, (a.z + b.z) / 2 + 0.5);
    return Math.abs(tangent[0] * (b.x - a.x) + tangent[1] * (b.z - a.z));
};

/** Where a point lies between two stretches of the band: `from` alone where `t` is 0, `to` alone at 1. */
export type StretchMix = { from: Stretch; to: Stretch; t: number };

/** Half the stretch over which one stretch of a world's band gives way to the next. */
const blendOf = (seed: number): number => {
    const dream = dreamOf(seed);
    if (dream.kind === 'custom') return journeyConfig.stepBlend;

    return worldPreset(dream.preset).blend ?? journeyEditions[journeyEditionOf(seed)].blend;
};

/**
 * How much of that wander the borders have on a walk that comes through every place there is, where a place may be three rooms long, and
 * how far past the streets of home they come to it.
 */
const dealtWander = { share: 0.5, within: 8 } as const;

/**
 * Which stretch of the band a point lies in, in chunk units, by how far along the band it lies with the
 * border's wander: its `index`, how far into that stretch it lies (`local`, in chunks) and each stretch's length.
 */
const stretchPlaceAt = (seed: number, point: { x: number; z: number }) => {
    const plan = journeyPlan(seed);
    const { borderWander } = journeyConfig;
    const wander =
        valueNoise(
            point.x / borderWander.wavelength,
            point.z / borderWander.wavelength,
            hash(seed, 'journey', 'border'),
        ) * borderWander.amount;
    const { borders, dealt } = plan;
    const straight = alongAt(seed, point);
    const wanders = dealt ? dealtWander.share * smoothstep(0, dealtWander.within, straight - borders[0]) : 1;
    const along = straight + wander * wanders;
    const past = borders.findIndex((border) => along < border);
    const index = clamp((past < 0 ? borders.length : past) - 1, 0, plan.stretches.length - 1);
    return { plan, along, index, local: along - borders[index], segment: borders[index + 1] - borders[index] };
};

/** Which of the ways on from home a point lies by: to the left of the way ahead (0), straight on, or to the right (2). */
const wayAt = ({ spine }: JourneyPlan, { x, z }: { x: number; z: number }): 0 | 1 | 2 => {
    const nearest = nearestSample(spine, x, z);
    const across = (z - nearest.z) * nearest.tangent[0] - (x - nearest.x) * nearest.tangent[1];
    const third = journeyConfig.ways.halfWidth / 3;
    return across < -third ? 0 : across > third ? 2 : 1;
};

/**
 * The families that lie at the ends of a world's streets of home: to the left of the way ahead, straight on, and to the right.
 * Where the railway leaves them lies the city, which it is a line of by then.
 */
const waysFromHome = (seed: number): FamilyId[] => {
    const { families, byRail } = journeyConfig.ways;
    const dealt = new SeededRandom(hash(seed, 'ways from home')).shuffle([...families]);
    const first = homeRailway(seed)?.tunnel?.first;
    if (!first) return dealt.slice(0, 3);

    const ways: FamilyId[] = dealt.filter((family) => family !== byRail).slice(0, 2);
    ways.splice(wayAt(journeyPlan(seed), { x: first.x + 0.5, z: first.z + 0.5 }), 0, byRail);
    return ways;
};

/**
 * The family of places at the end of the streets of home that lies on the side of the band a point does, in worlds whose
 * streets all join up: whichever way the player leaves by, they come to another.
 */
export const wayFromHomeAt = (seed: number, { x, z }: { x: number; z: number }): FamilyId | undefined => {
    const plan = journeyPlan(seed);
    if (!plan.homeStreets || !joinsStreets(plan.edition) || plan.dealt) return undefined;

    return waysFromHome(seed)[wayAt(plan, { x, z })];
};

/**
 * Which end of the streets of home a chunk lies just past, on the way out or on the way back: one of the first that are walked
 * into off the street, or of the last before it, on its level.
 */
export const besideHomeStreets = (seed: number, chunk: ChunkCoordinates): 'leaving' | 'returning' | undefined => {
    const plan = joinsStreets(journeyEditionOf(seed)) ? journeyPlan(seed) : undefined;
    const along = plan?.homeStreets && placeOf(plan, chunk)?.along;
    if (!plan?.homeStreets || along === undefined) return undefined;

    const { leavesAt, returnsFrom } = plan.homeStreets;
    const { level } = journeyConfig.ways;
    if (along >= leavesAt && along < leavesAt + level) return 'leaving';
    return along < returnsFrom && along >= returnsFrom - level ? 'returning' : undefined;
};

/** The places of a family that can be walked into off a street: none of those over the clouds, nor far under the ground. */
const streetStretch = (family: FamilyId, edition: JourneyEdition): Stretch => {
    const stretch = familyStretch(family, edition);
    const isOffStreet = ([zone]: [ZoneId, number | undefined]) => !zones[zone].aloft && !deepPlaces.includes(zone);
    return { ...stretch, zones: Object.fromEntries(typedEntries(stretch.zones).filter(isOffStreet)) };
};

/**
 * The stretches of the band at a point, in chunk units: they follow one another along it, each giving way
 * to the next over `blend` chunks either side of a border that wanders.
 */
export const stretchMixAt = (seed: number, point: { x: number; z: number }): StretchMix => {
    const { plan, index, local, segment } = stretchPlaceAt(seed, point);
    if (plan.dealt) return { from: plan.stretches[index], to: plan.stretches[index], t: 0 };

    const blend = blendOf(seed);
    const way = index < 2 ? wayFromHomeAt(seed, point) : undefined;
    const stretches = way ? [streetStretch(way, plan.edition), ...plan.stretches.slice(1)] : plan.stretches;
    if (index > 0 && local < blend)
        return { from: stretches[index - 1], to: stretches[index], t: smoothstep(-blend, blend, local) };
    if (index < stretches.length - 1 && segment - local < blend)
        return { from: stretches[index], to: stretches[index + 1], t: smoothstep(-blend, blend, local - segment) };
    return { from: stretches[index], to: stretches[index], t: 0 };
};

/** The side of the first place past the streets of home their railway goes by, if it is not straight on into it. */
const wayByRail = (seed: number): 0 | 2 | undefined => {
    const first = homeRailway(seed)?.tunnel?.first;
    const way = first && wayAt(journeyPlan(seed), { x: first.x + 0.5, z: first.z + 0.5 });
    return way === 1 ? undefined : way;
};

/**
 * A place a walk comes through, as it lies at a point: which it is, `index` of them, the stretch it is of, how far in from the nearer
 * end of it the point is, and how far along the band the middle of it is.
 */
export type PlaceOnWalk = { index: number; stretch: Stretch; zone: ZoneId; depth: number; middle: number };

/**
 * The place at a point of a walk that comes through every one there is, or undefined in any other. Past the streets of home others lie
 * for a little to either side of the first (`waysBeside`).
 */
export const placeOnWalk = (seed: number, point: { x: number; z: number }): PlaceOnWalk | undefined => {
    const { plan, along, index: at } = stretchPlaceAt(seed, point);
    if (!plan.dealt) return undefined;

    const before = plan.dealt.slice(0, at).reduce((sum, { places }) => sum + places.length, 0);
    const { places } = plan.dealt[at];
    const past = places.findIndex(({ to }) => along < to);
    const own = past < 0 ? places.length - 1 : past;
    const { zone, from, to } = places[own];
    const lies = { index: before + own, stretch: plan.stretches[at], middle: (from + to) / 2 };
    const way = along < from ? wayAt(plan, point) : 1;
    if (way !== 1) return { ...lies, zone: waysBeside(seed, zone, wayByRail(seed))[way], depth: 1 };

    return { ...lies, zone, depth: Math.max(0, Math.min(along - from, to - along)) };
};

/**
 * How far a point lies along the walk, in chunk units: `walk` from 0 at the bedroom to 1 at the far end,
 * and `stretch` from 0 where its stretch of places begins to 1 where it gives way to the next.
 */
export const progressAt = (seed: number, point: { x: number; z: number }): { walk: number; stretch: number } => {
    const { plan, along, local, segment } = stretchPlaceAt(seed, point);
    return { walk: clamp(along / plan.length, 0, 1), stretch: clamp(local / segment, 0, 1) };
};

const normalized = (odds: ZoneOdds): ZoneOdds => {
    const total = Object.values(odds).reduce((sum: number, weight) => sum + (weight ?? 0), 0) || 1;
    return Object.fromEntries(typedEntries(odds).map(([zone, weight]) => [zone, (weight ?? 0) / total]));
};

/**
 * A theme drawn for a district between two stretches: each stretch's own odds, weighed by how far the mix
 * has gone, so themes both share come up most where one gives way to the other. Its stretch is the one
 * that gave it the most. `themes` scales the odds of single themes before either stretch's are weighed.
 */
export const drawTheme = (
    mix: StretchMix,
    random: SeededRandom,
    themes: Partial<Record<ZoneId, number>> = {},
): { stretch: Stretch; zone: ZoneId } => {
    const scaled = (odds: ZoneOdds): ZoneOdds =>
        Object.fromEntries(typedEntries(odds).map(([zone, weight]) => [zone, (weight ?? 0) * (themes[zone] ?? 1)]));
    const from = normalized(scaled(mix.from.zones));
    const to = normalized(scaled(mix.to.zones));
    const odds: ZoneOdds = {};
    for (const zone of new Set([...Object.keys(from), ...Object.keys(to)] as ZoneId[]))
        odds[zone] = (1 - mix.t) * (from[zone] ?? 0) + mix.t * (to[zone] ?? 0);
    const zone = random.weighted(odds);
    const stretch = (1 - mix.t) * (from[zone] ?? 0) >= mix.t * (to[zone] ?? 0) ? mix.from : mix.to;
    return { stretch, zone };
};

const isOpenAir = (zone: ZoneId) => zones[zone].enclosure === 'outdoor';
const isGround = (zone: ZoneId) => zones[zone].terrain !== undefined;

/**
 * The theme of a chunk where a dead end may hold a glimpse of what lies ahead: at its last room, now and
 * then, a theme of the stretch after the one its door opens from (past the last, the dream that leaks in
 * anywhere), as open or as closed as the room's own theme, so the way to it holds. Elsewhere, the chunk's
 * own theme.
 */
export const glimpseZone = (seed: number, coordinates: ChunkCoordinates, own: ZoneId): ZoneId => {
    const plan = journeyPlan(seed);
    const place = placeOf(plan, coordinates);
    if (!place?.terminus || place.deadEnd === undefined || !plan.deadEnds[place.deadEnd].glimpse) return own;

    const { from } = plan.deadEnds[place.deadEnd];
    const here = stretchMixAt(seed, { x: from.x + 0.5, z: from.z + 0.5 }).to;
    const next = plan.stretches[plan.stretches.indexOf(here) + 1];
    const candidates: ZoneOdds = {};
    if (next) {
        for (const [zone, weight] of [...typedEntries(next.zones), ...typedEntries(next.pockets)])
            candidates[zone] = (candidates[zone] ?? 0) + (weight ?? 0);
    }
    for (const zone of journeyConfig.leaksAnywhere) candidates[zone] = (candidates[zone] ?? 0) + (next ? 0.3 : 1);
    const fitting = Object.fromEntries(
        typedEntries(candidates).filter(
            ([zone, weight]) =>
                (weight ?? 0) > 0 &&
                zone !== own &&
                !transitionConfig.connective.includes(zone) &&
                isOpenAir(zone) === isOpenAir(own) &&
                isGround(zone) === isGround(own) &&
                (!keepsLevels(plan.edition) || deepPlaces.includes(zone) === deepPlaces.includes(own)),
        ),
    ) as ZoneOdds;
    if (!Object.keys(fitting).length) return own;
    return new SeededRandom(hash(seed, 'journey', 'glimpse', coordinates.x, coordinates.z)).weighted(fitting);
};
