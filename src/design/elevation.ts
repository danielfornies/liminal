import { smoothstep } from '../shared/math';
import { hash, hashUnit, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { districtOf, voronoiCell } from '../world/zoneMap';
import { estateHeart, hillEstateConfig } from './hillEstate';
import { homeHeart } from './homeHill';
import { railTunnelAt } from './homeRailway';
import {
    besideHomeStreets,
    homeStreetsAt,
    type JourneyEdition,
    journeyEditionOf,
    keepsLevels,
    laysFactories,
    laysLongAisles,
    worldKey,
} from './journey';
import { formedLand, type LandForm, landFormOf, landKey, layLandForm } from './landForm';
import { blockAt, heldIn, type Precincts, precinctsHolding } from './precincts';
import { villaBuildingAt } from './villaBuildings';
import type { FamilyId } from './worldConfig';
import { worldConfig } from './worldConfig';
import { zones } from './zones';

/**
 * How a zone's floors sink or rise across its districts: `perChunk` metres for every chunk walked in from
 * the district's border (negative sinks), never past `limit`, and the odds `jitter` that a wing of it
 * stands a storey above or below where it would. A `steady` zone's wings never do, and `follow`, where set,
 * says how closely they follow the land in place of their family's: so the streets run on at one level for
 * blocks at a time, and climb only where the swell or a hill lifts them. A zone with a `wing` of its own, in
 * chunks, takes one level over wings that wide, riding the swell alone: room for squares of several chunks.
 * With `shelvesOf` it stands on the wings of another place, so the two meet on the level.
 */
export type LevelProfile = {
    perChunk: number;
    limit: number;
    jitter: number;
    steady?: true;
    follow?: number;
    wing?: number;
    /** The worlds that `wing` holds in, by their edition: every one, left out. The rest lay wings of the usual size. */
    wingIn?: (edition: JourneyEdition) => boolean;
    shelvesOf?: ZoneId;
    /** Whether a wing lies under the lowest of the ground over it (`groundConfig.under`) rather than on it. */
    sinks?: true;
};

/**
 * The world is not one floor. The land rolls in long slopes, hills and winding valleys, and open ground
 * follows it. Built places stand on whole storeys: each wing of a few chunks takes one level, riding a
 * slow swell that lifts and sinks everything built, so no level is the floor the rest branch from;
 * following the land as its family does; sinking or rising the deeper it lies inside a district of a theme
 * that goes down or up; and often a storey or two off from its neighbours. Where two levels meet, the
 * lower side's room climbs to the higher (any room with space for a stair, a stair hall, a tiered bath,
 * terraces), or a wall stands between them. Lengths are in metres; wing sizes in chunks.
 */
export const elevationConfig = {
    /** Built floors step by whole storeys. */
    storey: 4.5,
    /** A wing of floors at one level, as a Voronoi cell this many chunks across. */
    wingCellSize: 3,
    /**
     * The swell under every built place, in two lengths: a long one carrying whole quarters up and down
     * by several storeys, and a shorter one setting wing against wing. Built places follow it as far as
     * they do not follow the land.
     */
    drift: [
        { amplitude: 24, wavelength: 300 },
        { amplitude: 10, wavelength: 110 },
    ],
    /** Odds, on top of a zone's own jitter, that a wing stands a storey or two off where it would. */
    jitter: 0.3,
    land: {
        /** A slope running for kilometres. */
        tilt: { amplitude: 26, wavelength: 760 },
        hills: { amplitude: 9, wavelength: 190 },
        /** Winding valleys: how deep, how far apart, and how sharp their floors are. */
        valleys: { depth: 11, wavelength: 300, sharpness: 3 },
        detail: { amplitude: 1.3, wavelength: 46 },
    },
    /** How closely the built places of each family follow the land beneath them, from 0 to 1. */
    follow: {
        baths: 0.3,
        work: 0.3,
        grand: 0.3,
        raw: 0.4,
        city: 0.85,
        land: 1,
        megastructure: 0.2,
        retail: 0.4,
        overgrown: 1,
        fairground: 1,
        gardens: 0.8,
        nightFair: 0.7,
        sprawl: 0.85,
        frozen: 1,
        mire: 1,
        industry: 0.6,
        depths: 0.9,
        sacred: 0.4,
        heaven: 0.2,
        underworld: 0.6,
        nightlife: 0.7,
        learning: 0.5,
        art: 0.3,
    } satisfies Record<FamilyId, number>,
    profiles: {
        spa: { perChunk: 0, limit: 0, jitter: 0.2 },
        service: { perChunk: -0.8, limit: -9, jitter: 0.2 },
        nightPools: { perChunk: -3, limit: -22.5, jitter: 0.3 },
        sauna: { perChunk: 0, limit: 0, jitter: 0.3 },
        office: { perChunk: 2.2, limit: 18, jitter: 0.35 },
        hotel: { perChunk: 1.8, limit: 13.5, jitter: 0.3 },
        palace: { perChunk: 1, limit: 9, jitter: 0.25 },
        /** The cathedral keeps to its own floor: its height is in its vaults. */
        cathedral: { perChunk: 0, limit: 0, jitter: 0.25 },
        /** The spires climb towards the light, storey over storey. */
        celestial: { perChunk: 3, limit: 27, jitter: 0.4 },
        /** Flower hills roll with the land. */
        meadow: { perChunk: 0, limit: 0, jitter: 0 },
        /** The terraces of the convent go down the hill to the sea as the land does. */
        cliffTerraces: { perChunk: 0, limit: 0, jitter: 0 },
        /**
         * The ways above the clouds climb steadily, two storeys for every three chunks in, up to twelve, and
         * never stagger: so a straight stair, or a slanting one, climbs from each room to the next.
         */
        skyway: { perChunk: 3, limit: 54, jitter: 0, steady: true },
        fallenSky: { perChunk: 3, limit: 54, jitter: 0, steady: true },
        brutalist: { perChunk: -4.5, limit: -36, jitter: 0.35 },
        parking: { perChunk: -2.6, limit: -18, jitter: 0.3 },
        arcade: { perChunk: 0, limit: 0, jitter: 0.5 },
        /** The club goes down into basements, a stair at a time. */
        club: { perChunk: -1.5, limit: -9, jitter: 0.5 },
        /** A school climbs three storeys, wing over wing, joined by its stairwells. */
        school: { perChunk: 2.2, limit: 13.5, jitter: 0.4 },
        /** A gallery keeps to its floors, a grand stair now and then up to the next. */
        gallery: { perChunk: 0.8, limit: 9, jitter: 0.25 },
        street: { perChunk: 0, limit: 0, jitter: 0, steady: true, follow: 0.3 },
        alley: { perChunk: -0.5, limit: -4.5, jitter: 0.25 },
        /** The old town is heaped on its hill: every few houses stand on a shelf of their own. */
        oldTown: { perChunk: 0, limit: 0, jitter: 0, wing: 2, follow: 1 },
        flats: { perChunk: 0, limit: 0, jitter: 0 },
        /** Megablocks stand at the street's level: a plaza is one floor, and what climbs is inside each block. */
        megablock: { perChunk: 0, limit: 0, jitter: 0, wing: 14 },
        /** The sewers run under the city, deeper the further in. */
        sewer: { perChunk: -2.25, limit: -13.5, jitter: 0.3 },
        /** The metro lies in wide floors, each under the lowest of the ground over it, so its lines run on level. */
        metro: { perChunk: 0, limit: 0, jitter: 0, wing: 9, sinks: true },
        amberHalls: { perChunk: 1.5, limit: 9, jitter: 0.3 },
        field: { perChunk: 0, limit: 0, jitter: 0 },
        downs: { perChunk: 0, limit: 0, jitter: 0 },
        /** The corn and the back gardens lie on wide level shelves of the hills, a few steps from one to the next. */
        cornfield: { perChunk: 0, limit: 0, jitter: 0, wing: 7, follow: 1 },
        courtyard: { perChunk: 0, limit: 0, jitter: 0, wing: 6 },
        backyards: { perChunk: 0, limit: 0, jitter: 0, wing: 6, follow: 1 },
        /** Houses stand on the shelves their gardens lie on, so a back step is the most there is between them. */
        houses: { perChunk: 0, limit: 0, jitter: 0, wing: 6, follow: 1, shelvesOf: 'backyards' },
        desert: { perChunk: 0, limit: 0, jitter: 0 },
        poolrooms: { perChunk: -2.5, limit: -22.5, jitter: 0.35 },
        /** The megastructure has no top: it climbs storey over storey, and its wings stagger wildly. */
        megastructure: { perChunk: 4.5, limit: 36, jitter: 0.6 },
        /** The machines stand floor on floor, each wide enough for a hall that runs on out of sight. */
        mainframe: { perChunk: 1.5, limit: 13.5, jitter: 0.3, wing: 7, wingIn: laysLongAisles },
        /** The halls of the airport lie level with its field. */
        airport: { perChunk: 0, limit: 0, jitter: 0, steady: true, wing: 16 },
        mall: { perChunk: 0, limit: 0, jitter: 0, steady: true, wing: 16 },
        /** Every road of the viaducts lies at one height over a wide stretch, and the next stretch a storey or two off it. */
        viaduct: { perChunk: 0, limit: 0, jitter: 0.2, wing: 9 },
        furnitureStore: { perChunk: 0, limit: 0, jitter: 0.2 },
        forest: { perChunk: 0, limit: 0, jitter: 0 },
        sea: { perChunk: 0, limit: 0, jitter: 0 },
        winter: { perChunk: 0, limit: 0, jitter: 0 },
        swamp: { perChunk: 0, limit: 0, jitter: 0 },
        /** The works stagger: a shop floor a storey up from the next, a gantry between them. */
        works: { perChunk: 1.5, limit: 13.5, jitter: 0.4 },
        gasworks: { perChunk: 0, limit: 0, jitter: 0 },
        cemetery: { perChunk: 0, limit: 0, jitter: 0 },
        canyon: { perChunk: 0, limit: 0, jitter: 0 },
        /** Caves go down and keep going: two storeys for every chunk in, and their wings stagger. */
        cave: { perChunk: -9, limit: -81, jitter: 0.5 },
        /** The catacombs sink under the church, a storey for every chunk in. */
        catacombs: { perChunk: -4.5, limit: -36, jitter: 0.4 },
        /** Hell goes down further than anything: three storeys for every chunk in, and no floor to it. */
        hell: { perChunk: -13.5, limit: -180, jitter: 0.6 },
        fair: { perChunk: 0, limit: 0, jitter: 0 },
        ghostPark: { perChunk: 0, limit: 0, jitter: 0 },
        nightFair: { perChunk: 0, limit: 0, jitter: 0 },
        fairHall: { perChunk: 0, limit: 0, jitter: 0.4 },
        /** Broad shelves of the land, the gardens and the glasshouses in them on the same ones, so ponds lie level. */
        japaneseGarden: { perChunk: 0, limit: 0, jitter: 0, wing: 9, follow: 1 },
        winterGarden: { perChunk: 0, limit: 0, jitter: 0, wing: 9, follow: 1, shelvesOf: 'japaneseGarden' },
        bedroom: { perChunk: 0, limit: 0, jitter: 0 },
        realBedroom: { perChunk: 0, limit: 0, jitter: 0 },
        house: { perChunk: 0, limit: 0, jitter: 0 },
    } satisfies Record<ZoneId, LevelProfile>,
    /** The most one room climbs between its floor and an opening: four storeys. */
    maximumRise: 18,
    /** Odds that a chunk above a neighbour storeys below, which a room of its zone can descend to, does. */
    descentChance: 0.6,
    /** Odds that a chunk below a neighbouring level takes a room built to climb, not one of its zone's own. */
    connectorChance: 0.4,
    /** With fewer rooms of its own than this that take a stair, a zone climbs by those built to as well. */
    fewClimbingRooms: 2,
    /** A built floor within this of open ground beside it meets it, the ground sloping to its openings. */
    groundReach: 6,
    /**
     * On the journey, built floors this many rooms in from open ground still step towards it, a room's climb
     * at a time, so halls high above the land, or sunk far below it, come down or up to it over the last
     * rooms before it rather than at a cliff no room can climb.
     */
    landRamp: 4,
    /** Chunks this close to the origin hall, in chunks, stand at its level. */
    originRadius: 1,
} as const;

/**
 * Where the ground is, in worlds that keep to it (`keepsLevels`): whatever is open to the sky lies on it, however high or deep
 * the walk had come before, and a deep place lies under it, so that it is gone down to and climbed out of.
 */
export const groundConfig = {
    /** How far under the ground each deep place lies at the least, in metres. */
    under: { sewer: 9, metro: 9, catacombs: 13.5, cave: 13.5, hell: 31.5 } as Partial<Record<ZoneId, number>>,
    /** How far off, in chunks, open ground lies over a deep place, so that nobody looks down on it. */
    over: 2,
} as const;

/** Whether a zone is a built place under the open sky, on a floor of its own rather than on the land as it rolls. */
export const isOpenFloor = (zone: ZoneId): boolean =>
    zones[zone].enclosure === 'outdoor' && !isLand(zone) && zones[zone].aloft === undefined;

/** Whether a zone's floor is the land itself, rolling with it, instead of a built floor at one level. */
export const isLand = (zone: ZoneId): boolean => zones[zone].terrain !== undefined;

const fractal = (x: number, z: number, wavelength: number, seed: number) =>
    valueNoise(x / wavelength, z / wavelength, seed);

/**
 * 0 along the floors of the land's winding valleys, and further from 0 up either side of them. A slow warp bends
 * the valleys so they wind instead of running along the noise grid.
 */
export const valleyLine = (seed: number, x: number, z: number): number => {
    const { wavelength } = elevationConfig.land.valleys;
    const bend = fractal(x, z, wavelength * 0.8, hash(seed, 'land', 'bend')) * 0.35;
    return fractal(x, z, wavelength, hash(seed, 'land', 'valley')) + bend * 0.5;
};

/** The small swells of the land at a world point. */
const ripples = (seed: number, x: number, z: number): number => {
    const { amplitude, wavelength } = elevationConfig.land.detail;
    return amplitude * fractal(x, z, wavelength, hash(seed, 'land', 'detail'));
};

/** The land's relief at a world point, before the origin is levelled to 0, with this `share` of its long tilt. */
const relief = (seed: number, x: number, z: number, share = 1): number => {
    const { tilt, hills, valleys } = elevationConfig.land;
    const valley = Math.abs(valleyLine(seed, x, z));
    return (
        share * tilt.amplitude * fractal(x, z, tilt.wavelength, hash(seed, 'land', 'tilt')) +
        hills.amplitude * fractal(x, z, hills.wavelength, hash(seed, 'land', 'hills')) -
        valleys.depth * (1 - smoothstep(0, 0.55, valley)) ** valleys.sharpness +
        ripples(seed, x, z)
    );
};

/** How much of the long tilt is left where the land comes down to one sea: the way down to it takes the rest. */
const tiltToSea = 0.3;

/** Lays the land of a world by `form` (`landForm.ts`), or as it lies by itself where that is undefined. */
export const useLandForm = (seed: number, form: LandForm | undefined): void =>
    layLandForm(seed, form, {
        relief: ([x, z]) => relief(seed, x, z, tiltToSea),
        ripples: ([x, z]) => ripples(seed, x, z),
        storey: elevationConfig.storey,
    });

const originReliefs = new Map<number, number>();

/** The height of the land at a world point in metres, 0 at the middle of the origin hall. */
export const landHeight = (seed: number, [x, z]: Vec2): number => {
    const form = landFormOf(seed);
    if (form) return formedLand(form, [x, z], relief(seed, x, z, tiltToSea), ripples(seed, x, z));

    let origin = originReliefs.get(seed);
    if (origin === undefined) {
        const middle = worldConfig.chunkSize / 2;
        origin = relief(seed, middle, middle);
        originReliefs.set(seed, origin);
    }
    return relief(seed, x, z) - origin;
};

const driftRelief = (seed: number, x: number, z: number): number =>
    elevationConfig.drift.reduce(
        (sum, { amplitude, wavelength }, index) =>
            sum + amplitude * fractal(x, z, wavelength, hash(seed, 'drift', index)),
        0,
    );

const originDrifts = new Map<number, number>();

/** The swell under built places at a world point in metres, 0 at the middle of the origin hall. */
const driftHeight = (seed: number, [x, z]: Vec2): number => {
    let origin = originDrifts.get(seed);
    if (origin === undefined) {
        const middle = worldConfig.chunkSize / 2;
        origin = driftRelief(seed, middle, middle);
        originDrifts.set(seed, origin);
    }
    return driftRelief(seed, x, z) - origin;
};

const chunkCenter = ({ x, z }: ChunkCoordinates): Vec2 => [
    (x + 0.5) * worldConfig.chunkSize,
    (z + 0.5) * worldConfig.chunkSize,
];

/** Wing levels already worked out, by world and wing; the rules are pure, so they never go stale. */
const wingLevels = new Map<string, number>();

/** The level of a wing of built floors, whose point lies at `point` in chunk units. */
const wingLevel = (seed: number, cell: { x: number; z: number }, point: { x: number; z: number }): number => {
    const key = `${worldKey(seed)}/${landKey(seed)},${cell.x},${cell.z}`;
    const known = wingLevels.get(key);
    if (known !== undefined) return known;

    const { storey, follow, profiles } = elevationConfig;
    const at = { x: Math.floor(point.x), z: Math.floor(point.z) };
    const district = districtOf(seed, at);
    const profile: LevelProfile = profiles[district.zone];
    const sunk = profile.perChunk * district.depth;
    const shift = profile.limit < 0 ? Math.max(profile.limit, sunk) : Math.min(profile.limit, sunk);
    const odds = profile.steady ? 0 : Math.min(0.9, profile.jitter + elevationConfig.jitter);
    const roll = hashUnit(seed, 'wing', cell.x, cell.z);
    const storeys = hashUnit(seed, 'wing', cell.x, cell.z, 'storeys') < 0.3 ? 2 : 1;
    const jitter = (roll < odds / 2 ? -storey : roll > 1 - odds / 2 ? storey : 0) * storeys;
    const center = chunkCenter(at);
    const following = profile.follow ?? follow[district.family];
    const land = following * landHeight(seed, center) + (1 - following) * driftHeight(seed, center);
    const level = Math.round((land + shift + jitter) / storey) * storey;
    if (wingLevels.size > 50_000) wingLevels.clear();
    wingLevels.set(key, level);
    return level;
};

/**
 * The block of `zone` a chunk belongs to, by its first chunk, if it stands in one. In worlds planned before there were
 * factories, any chunk of a hall that falls where a block might lie counts as one.
 */
const standsInBlock = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    precincts: Precincts,
): ChunkCoordinates | undefined => {
    const block = blockAt(seed, coordinates, precincts);
    if (!block || !laysFactories(journeyEditionOf(seed))) return block;

    return heldIn(seed, block, districtOf(seed, block).zone, precincts) === zone ? block : undefined;
};

/** Whether a built chunk of `zone` stands in a block of its own with open country round it, as a cave through the wall of a canyon. */
export const standsInTheOpen = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): boolean =>
    precinctsHolding(zone, journeyEditionOf(seed)).some((precincts) => {
        const block = standsInBlock(seed, coordinates, zone, precincts);
        return !!block && zones[districtOf(seed, block).zone].enclosure === 'outdoor';
    });

/**
 * The rooms round the court beginning at `block`, two to a side. A court lies at the level of the highest of them, so that
 * every stair to it is climbed indoors.
 */
const roomsRoundCourt = ({ x, z }: ChunkCoordinates): ChunkCoordinates[] =>
    [0, 1].flatMap((along) => [
        { x: x + along, z: z - 1 },
        { x: x + along, z: z + 2 },
        { x: x - 1, z: z + along },
        { x: x + 2, z: z + along },
    ]);

/** The rooms round the court a chunk of a courtyard lies in, or none where it stands in no block. */
export const roomsRoundCourtOf = (seed: number, coordinates: ChunkCoordinates): ChunkCoordinates[] => {
    const blocks = precinctsHolding('courtyard', journeyEditionOf(seed)).flatMap(
        (precincts) => standsInBlock(seed, coordinates, 'courtyard', precincts) ?? [],
    );
    return blocks.slice(0, 1).flatMap(roomsRoundCourt);
};

/** The storey nearest the land at the middle of a chunk. */
const storeyOfLand = (seed: number, coordinates: ChunkCoordinates): number => {
    const { storey } = elevationConfig;
    return Math.round(landHeight(seed, chunkCenter(coordinates)) / storey) * storey;
};

/** The level of a wing `wing` chunks across, following the land as closely as `follow` says and otherwise the swell. */
const shelfLevel = (
    seed: number,
    { x, z }: ChunkCoordinates,
    { wing, follow, of }: { wing: number; follow: number; of: ZoneId },
): number => {
    const { point: middle } = voronoiCell(x + 0.5, z + 0.5, wing, hash(seed, 'wings', of));
    const center = chunkCenter({ x: Math.floor(middle.x), z: Math.floor(middle.z) });
    const height = follow * landHeight(seed, center) + (1 - follow) * driftHeight(seed, center);
    return Math.round(height / elevationConfig.storey) * elevationConfig.storey;
};

/**
 * The level of a wing `wing` chunks across that lies under the lowest ground over it, by a storey more than its zone must, so
 * that the ground rolling over it leaves its floor in one piece.
 */
const sunkLevel = (
    seed: number,
    { x, z }: ChunkCoordinates,
    { wing, zone }: { wing: number; zone: ZoneId },
): number => {
    const { storey } = elevationConfig;
    const { point: middle } = voronoiCell(x + 0.5, z + 0.5, wing, hash(seed, 'wings', zone));
    const reach = [-0.5, 0, 0.5].map((share) => share * wing);
    const lowest = Math.min(
        ...reach.flatMap((dx) =>
            reach.map((dz) =>
                landHeight(seed, chunkCenter({ x: Math.floor(middle.x + dx), z: Math.floor(middle.z + dz) })),
            ),
        ),
    );
    // By two storeys at a time, so that floors side by side mostly lie at one level.
    return Math.floor((lowest - (groundConfig.under[zone] ?? 0) - storey) / (2 * storey)) * 2 * storey;
};

/**
 * The level of a built place open to the sky in a world that keeps to the ground: one shelf of the land for a whole wing of
 * it, and for a block of it in the middle of a building, the storey nearest the ground there.
 */
const openFloorLevel = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): number => {
    for (const precincts of precinctsHolding(zone, journeyEditionOf(seed))) {
        const block = standsInBlock(seed, coordinates, zone, precincts);
        if (block) return storeyOfLand(seed, block);
    }
    // Home stands at 0, and its street with it.
    if (homeStreetsAt(seed, coordinates) === 'leaving') return 0;

    const heart = zone === hillEstateConfig.zone ? estateHeart(seed, coordinates) : undefined;
    if (heart) return storeyOfLand(seed, heart);

    const { wing = elevationConfig.wingCellSize, shelvesOf }: LevelProfile = elevationConfig.profiles[zone];
    // The alleys run between the streets, on the same shelves.
    return shelfLevel(seed, coordinates, { wing, follow: 1, of: shelvesOf ?? (zone === 'alley' ? 'street' : zone) });
};

/** The level of a place that stands off the end of a street of home, its ground floor on that of the street; undefined for any other. */
const levelBesideHome = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): number | undefined => {
    const { sinks }: LevelProfile = elevationConfig.profiles[zone];
    const streets = sinks || zones[zone].aloft ? undefined : besideHomeStreets(seed, coordinates);
    if (!streets) return undefined;
    return streets === 'leaving' ? 0 : storeyOfLand(seed, homeHeart(seed, streets));
};

/**
 * The world height of a chunk's floor plane by the rules alone. Open land stands at the height of the
 * land at its middle, its ground rolling above and below; built places take the level of their wing.
 */
export const proceduralElevation = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId): number => {
    const { originRadius, wingCellSize } = elevationConfig;
    if (Math.max(Math.abs(coordinates.x), Math.abs(coordinates.z)) <= originRadius) return 0;
    if (isLand(zone)) return Math.round(landHeight(seed, chunkCenter(coordinates)) * 100) / 100;
    // It lies level with its track on the street.
    if (railTunnelAt(seed, coordinates)) return 0;
    const building = villaBuildingAt(seed, coordinates);
    if (building?.zone === zone) {
        const street = Math.round(landHeight(seed, chunkCenter(building.first)) * 100) / 100;
        return building.isCellar ? street - elevationConfig.storey : street;
    }
    const beside = levelBesideHome(seed, coordinates, zone);
    if (beside !== undefined) return beside;
    if (isOpenFloor(zone) && keepsLevels(journeyEditionOf(seed))) return openFloorLevel(seed, coordinates, zone);
    const profile: LevelProfile = elevationConfig.profiles[zone];
    const { follow = 0, shelvesOf, sinks } = profile;
    const wing = profile.wingIn?.(journeyEditionOf(seed)) === false ? undefined : profile.wing;
    // A hall standing in a fair, or a factory in a yard, stands on the land there, at one level from end to end. A
    // glasshouse shares the shelves of the garden it stands in instead, and a building the level of its street.
    for (const precincts of shelvesOf ? [] : precinctsHolding(zone, journeyEditionOf(seed))) {
        const block = standsInBlock(seed, coordinates, zone, precincts);
        if (block && precincts.onItsHost) {
            const { zone: host } = districtOf(seed, block);
            const level = (chunk: ChunkCoordinates) => proceduralElevation(seed, chunk, host);
            return zone === 'courtyard' ? Math.max(...roomsRoundCourt(block).map(level)) : level(block);
        }
        if (block) return Math.round(landHeight(seed, chunkCenter(block)) * 100) / 100;
    }

    if (wing && sinks) return sunkLevel(seed, coordinates, { wing, zone });
    if (wing) return shelfLevel(seed, coordinates, { wing, follow, of: shelvesOf ?? zone });

    const wings = hash(seed, 'wings');
    const { cell, point } = voronoiCell(coordinates.x + 0.5, coordinates.z + 0.5, wingCellSize, wings);
    const home = voronoiCell(0.5, 0.5, wingCellSize, wings).cell;
    return cell.x === home.x && cell.z === home.z ? 0 : wingLevel(seed, cell, point);
};
