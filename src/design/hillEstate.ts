import { floorMod } from '../shared/math';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Axis, Vec2 } from '../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side, type ZoneId } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { chunkKey, neighborOf } from '../world/chunkKeys';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { hasHomeHill, homeHillConfig, outOnHill } from './homeHill';
import { homeRailway, railTunnelAt, railwayEdge } from './homeRailway';
import {
    alongAt,
    hasHomeStreets,
    homeStreetsAt,
    type JourneyPlan,
    joinsStreets,
    journeyEditionOf,
    journeyPlan,
    laysRailways,
    middleAt,
    shutsGardens,
} from './journey';
import { type Ground, joinStreets, type StreetNetwork } from './streetNetwork';
import { streetPlan } from './streetPlan';
import { villaDoorOn } from './villaBuildings';
import type { WeatherOdds } from './weather';
import { bedroomConfig, type EdgeOdds } from './worldConfig';

/**
 * The estate on the hill: a good stretch of the back gardens where the houses show their fronts, laid out in straight streets
 * of villas behind garden walls, on a summer afternoon with nobody out. Every estate of a world lies on one plan, so its
 * streets run on from room to room, and two estates side by side are one.
 */

/**
 * Where a chunk lies on the plan: on a street, on the shorter street that joins two of them, where they cross, on the avenue or
 * where a side street crosses that, on the railway that runs between two streets in place of a row of houses or where a side street
 * comes to that, or on the land between: a `plot` with a house on it, shut to everyone, or a `green` anyone may walk on.
 */
export type EstatePlace =
    'street' | 'side' | 'crossing' | 'avenue' | 'avenueCrossing' | 'railway' | 'levelCrossing' | 'plot' | 'green';

type EstateLayout = { ground: { cellSize: number; share: number }; blocks: { across: number; along: number } };

export const hillEstateConfig = {
    zone: 'backyards',
    /**
     * How it is laid out, by the edition of a world: the ground the back gardens are parted into for it, in cells of so many
     * chunks, and the share of them that are an estate; then the chunks from one street to the next, and from one side street to
     * the next. Worlds that shut its gardens have it large, each estate on one shelf of the hill, so that its streets run long.
     */
    layouts: {
        first: { ground: { cellSize: 8, share: 0.45 }, blocks: { across: 2, along: 3 } },
        long: { ground: { cellSize: 16, share: 0.6 }, blocks: streetPlan.blocks },
    },
    /** How wide the way out is where a street comes to the border of the estate, in metres. */
    roadWidth: 4.6,
    /**
     * One street in so many is the avenue, with a promenade under planes down the middle of it. Where the streets of home lie on
     * their hill (`homeHill.ts`) there is one at the foot of it on either side instead, the railway beside one of them.
     */
    avenueEvery: streetPlan.avenueEvery,
    /**
     * Where a railway runs instead of a row of houses, in worlds that have one: a row in so many, the first of them so far from the
     * avenue, which neither of the streets beside it is.
     */
    railways: { every: 12, first: streetPlan.railway },
    /** The share of the land between its streets that nobody has built on. */
    greens: 0.2,
    /**
     * Where its streets all join up (`streetNetwork.ts`): how far along and across its streets the grid of them is shifted, so that
     * the home stands on a plot between two of them; the share of its blocks that are a park from end to end; and how many of
     * the garden walls it shares with another place have a door in them.
     */
    joined: { shift: streetPlan.shift, parks: 0.24, doors: 0.4 },
    /** The rooms of each place, which come up nowhere else in the gardens. */
    rooms: {
        street: ['villaStreet'],
        side: ['villaStreet'],
        crossing: ['villaCrossing'],
        avenue: ['planeAvenue'],
        avenueCrossing: ['avenueCrossing', 'estateRoundabout', 'roundSquare'],
        railway: ['estateRailway', 'railwayLiftHead', 'railwayStairHead'],
        levelCrossing: ['levelCrossing'],
        plot: [
            'villaPlot',
            'ochreVilla',
            'whiteWallGarden',
            'pinkCottage',
            'terraceHouse',
            'roofTerraceHouse',
            'rowOfHouses',
            'steppedHouse',
            'slateHouse',
            'finHouse',
        ],
        green: ['pinePark', 'pineLot'],
    },
    /** The street that climbs to a higher part of the estate, in place of a flat one, and the most it climbs, in metres. */
    climb: { room: 'climbingStreet', most: 4.6 },
    /**
     * How much likelier each weather is over it than over the other gardens, and how much sooner one gives way to the next: a
     * summer on a hill, mostly blue, with a storm out of it most afternoons.
     */
    weather: {
        leans: {
            clear: 3.2,
            overcast: 0.45,
            fog: 0.35,
            drizzle: 0.5,
            rain: 0.9,
            gale: 2,
            distantStorm: 3,
            storm: 1.2,
            thunderhead: 6,
        },
        pace: 1.5,
    },
    /** The light over it by day: a clear sky, a high sun and very little haze. It keeps the hours, so evening comes, and night. */
    summer: {
        hours: true,
        fog: { color: '#c6d8eb', densityPerMeter: 0.0062 },
        sky: { zenithColor: '#4f93f5', stars: 0, clouds: 0.66 },
        hemisphere: { skyColor: '#c2d8ff', groundColor: '#a08c68', intensity: 1.15 },
        sun: { intensity: 6, color: '#fff1da' },
        exposure: 1.42,
        darkness: 0,
        grade: { tint: [1.09, 1.07, 1.06], shade: [0.86, 0.9, 0.98], saturation: 1.16, contrast: 1.1, vignette: 0.15 },
    },
} as const satisfies {
    zone: ZoneId;
    layouts: Record<'first' | 'long', EstateLayout>;
    avenueEvery: number;
    railways: { every: number; first: number };
    greens: number;
    joined: { shift: { along: number; across: number }; parks: number; doors: number };
    roadWidth: number;
    rooms: Record<EstatePlace, readonly ArchetypeId[]>;
    climb: { room: ArchetypeId; most: number };
    weather: { leans: WeatherOdds; pace: number };
    summer: Partial<ZoneDefinition['atmosphere']>;
};

const estateRooms: ReadonlySet<ArchetypeId> = new Set([
    ...Object.values(hillEstateConfig.rooms).flat(),
    hillEstateConfig.climb.room,
]);

const avenueRooms: ReadonlySet<ArchetypeId> = new Set([
    ...hillEstateConfig.rooms.avenue,
    ...hillEstateConfig.rooms.avenueCrossing,
]);

/** A street of the estate from side to side, in metres: its garden walls, its pavements, its roads and what lies down the middle. */
export type StreetSection = {
    walls: Vec2;
    pavements: readonly [Vec2, Vec2];
    roads: readonly Vec2[];
    /** The promenade of the avenue, where its planes stand across it, and where along each stretch. */
    promenade?: { across: Vec2; rows: Vec2; along: Vec2 };
};

export const streetSections = {
    street: {
        walls: [3.72, 12.28],
        pavements: [
            [3.9, 5.1],
            [10.9, 12.1],
        ],
        roads: [[5.1, 10.9]],
    },
    avenue: {
        walls: [1.55, 14.45],
        pavements: [
            [1.73, 2.9],
            [13.1, 14.27],
        ],
        roads: [
            [2.9, 5.3],
            [10.7, 13.1],
        ],
        promenade: { across: [5.3, 10.7], rows: [6.05, 9.95], along: [4, 12] },
    },
} as const satisfies Record<string, StreetSection>;

/** Where the pole and the lamp of a stretch of street stand, along it and across. */
export const streetPosts = { pole: [4.8, 4.8], lamp: [12.4, 11.2] } as const satisfies Record<string, Vec2>;

/** Whether a room is of the avenue, which has its wires underground. */
export const isAvenueRoom = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && avenueRooms.has(archetype);

export const isEstateRoom = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && estateRooms.has(archetype);

const layoutOf = (seed: number): EstateLayout =>
    hillEstateConfig.layouts[shutsGardens(journeyEditionOf(seed)) ? 'long' : 'first'];

/** How far apart the streets of a world's estates lie, and their side streets, in chunks. */
export const estateBlocksOf = (seed: number): EstateLayout['blocks'] => layoutOf(seed).blocks;

/** Whether a chunk of the back gardens lies on an estate. The streets of home always do. */
export const liesOnEstate = (seed: number, chunk: ChunkCoordinates): boolean => {
    if (homeStreetsAt(seed, chunk)) return true;

    const { x, z } = chunk;
    const { cellSize, share } = layoutOf(seed).ground;
    const { cell } = voronoiCell(x + 0.5, z + 0.5, cellSize, hash(seed, 'estate ground'));
    return new SeededRandom(hash(seed, 'hill estate', cell.x, cell.z)).chance(share);
};

/** Whether a chunk stands on an estate that keeps all its ground, so no pocket or row of empty houses cuts a street short. */
export const keepsItsGround = (seed: number, chunk: ChunkCoordinates, zone: ZoneId): boolean =>
    zone === 'backyards' && shutsGardens(journeyEditionOf(seed)) && liesOnEstate(seed, chunk);

/** The chunk at the heart of the estate that `chunk` lies on, by whose ground the whole of it stands, in worlds where each is one shelf. */
export const estateHeart = (seed: number, chunk: ChunkCoordinates): ChunkCoordinates | undefined => {
    if (!shutsGardens(journeyEditionOf(seed)) || !liesOnEstate(seed, chunk)) return undefined;

    const streets = homeStreetsAt(seed, chunk);
    if (streets) return homeHeart(seed, streets);

    const { cellSize } = layoutOf(seed).ground;
    const { point } = voronoiCell(chunk.x + 0.5, chunk.z + 0.5, cellSize, hash(seed, 'estate ground'));
    return { x: Math.floor(point.x), z: Math.floor(point.z) };
};

/** The axis the streets of a world's estates run along: straight out from home, where the walk sets off down them. */
export const estateAxis = (seed: number): Axis => {
    if (hasHomeStreets(seed)) return ['n', 's'].includes(bedroomConfig.door.side) ? 'z' : 'x';
    return hash(seed, 'estate streets') % 2 ? 'x' : 'z';
};

/** How deep the open ground is that the walk comes back to the streets of home over, in chunks. */
const wayHome = 1.5;

/** The middle of the streets of home, on the way out or on the way back. */
export const homeHeart = (seed: number, streets: 'leaving' | 'returning'): ChunkCoordinates => {
    const { length, homeStreets } = journeyPlan(seed);
    const { leavesAt, returnsFrom } = homeStreets ?? { leavesAt: 0, returnsFrom: length };
    const { x, z } = middleAt(seed, streets === 'leaving' ? leavesAt / 2 : (returnsFrom + length) / 2);
    return { x: Math.floor(x), z: Math.floor(z) };
};

/**
 * The chunk an estate is planned and drawn by: its own, but on the way back down the streets of home the one that lies there
 * on the way out. So the whole of them comes again as it was, street for street and house for house.
 */
export const streetTwin = (seed: number, chunk: ChunkCoordinates): ChunkCoordinates => {
    if (homeStreetsAt(seed, chunk) !== 'returning') return chunk;

    const [out, back] = [homeHeart(seed, 'leaving'), homeHeart(seed, 'returning')];
    return { x: chunk.x - back.x + out.x, z: chunk.z - back.z + out.z };
};

/**
 * Where a chunk lies on the grid its world's streets are ruled by: how far along them, and across. A street runs along where
 * `across` is a multiple of the grid's own, and a side street runs across where `along` is.
 */
export const onStreetGrid = (seed: number, chunk: ChunkCoordinates): { along: number; across: number } => {
    const { x, z } = streetTwin(seed, chunk);
    const [along, across] = estateAxis(seed) === 'x' ? [x, z] : [z, x];
    if (!joinsStreets(journeyEditionOf(seed))) return { along, across };

    const { shift } = hillEstateConfig.joined;
    return { along: along - shift.along, across: across - shift.across };
};

/** Whether a railway runs along the `row` of a world's estates, counted across their streets, that `chunk` lies in. */
const isRailwayRow = (seed: number, chunk: ChunkCoordinates, row: number): boolean => {
    const own = homeStreetsAt(seed, chunk) && homeRailway(seed);
    if (own) return own.row === row;

    const { every, first } = hillEstateConfig.railways;
    return laysRailways(journeyEditionOf(seed)) && floorMod(row, every) === first;
};

/** Whether the street along the `row` `chunk` lies in is an avenue: one in so many, or, on the hill of home, the one at its foot on either side. */
const isAvenueRow = (seed: number, chunk: ChunkCoordinates, row: number): boolean => {
    if (hasHomeHill(seed) && homeStreetsAt(seed, chunk)) return outOnHill(row) === homeHillConfig.foot.avenue;
    return floorMod(row, layoutOf(seed).blocks.across * hillEstateConfig.avenueEvery) === 0;
};

/** Whether a chunk lies where the walk first comes back to the streets of home, from whatever it comes out of. */
const isWayHome = (seed: number, chunk: ChunkCoordinates): boolean => {
    const returnsFrom = journeyPlan(seed).homeStreets?.returnsFrom;
    if (returnsFrom === undefined) return false;

    const along = alongAt(seed, { x: chunk.x + 0.5, z: chunk.z + 0.5 });
    // Past the line the streets lie by another plan, which those before it are not to run up against a house of.
    const isBefore = joinsStreets(journeyEditionOf(seed)) && along >= returnsFrom - wayHome;
    return homeStreetsAt(seed, chunk) === 'returning' ? along < returnsFrom + wayHome : isBefore;
};

const isSameChunk = (a: ChunkCoordinates, b: ChunkCoordinates): boolean => a.x === b.x && a.z === b.z;

const isHomeChunk = (chunk: ChunkCoordinates): boolean =>
    isSameChunk(chunk, bedroomConfig.chunk) || isSameChunk(chunk, bedroomConfig.house);

/** The ways along a world's streets, and those across them. */
const bearingsOf = (seed: number) =>
    estateAxis(seed) === 'x'
        ? ({ along: ['w', 'e'], across: ['n', 's'] } as const)
        : ({ along: ['n', 's'], across: ['w', 'e'] } as const);

const isOnBand = (plan: JourneyPlan, chunk: ChunkCoordinates): boolean => {
    const place = plan.places.get(chunkKey(chunk));
    return !!place && place.deadEnd === undefined;
};

/** The networks of the worlds walked lately, by the lie of their land. */
const networks = new WeakMap<JourneyPlan['places'], StreetNetwork>();

/**
 * The streets of a world's estates, joined up over the whole of its walk, whatever place lies there: an estate has those that
 * fall on its ground, and one that runs on into another place leads out into it. Undefined in worlds whose streets may just end.
 */
const networkOf = (seed: number): StreetNetwork | undefined => {
    if (!joinsStreets(journeyEditionOf(seed))) return undefined;

    const plan = journeyPlan(seed);
    const known = networks.get(plan.places);
    if (known) return known;

    const { along: lengthwise, across: crosswise } = bearingsOf(seed);
    const { blocks } = layoutOf(seed);
    const { house } = bedroomConfig;
    const isReturning = (chunk: ChunkCoordinates) => homeStreetsAt(seed, chunk) === 'returning';
    const grounds = new Map<string, Ground>();
    for (const [key, place] of plan.places) {
        const [x, z] = key.split(',').map(Number);
        const chunk = { x, z };
        // No street crosses over where the railway has gone into the ground.
        if (place.deadEnd !== undefined || isHomeChunk(chunk) || railTunnelAt(seed, chunk)) continue;

        const at = onStreetGrid(seed, chunk);
        const runs = {
            along: floorMod(at.across, blocks.across) === 0,
            across: floorMod(at.along, blocks.along) === 0,
        };
        const ways = [...(runs.along ? lengthwise : []), ...(runs.across ? crosswise : [])];
        const waysOut = ways.filter((side) => {
            const beside = neighborOf(chunk, side);
            return isOnBand(plan, beside) && isReturning(beside) !== isReturning(chunk);
        });
        // Before the front door the street runs straight on, or the gate of the patio would open onto a crossing.
        const isByHome =
            Math.abs(z - house.z) + Math.abs(x - house.x) <= 2 &&
            (lengthwise[0] === 'n' ? z === house.z : x === house.x);
        grounds.set(key, { chunk, runs, isJoinable: !isByHome && !isRailwayRow(seed, chunk, at.across), waysOut });
    }
    const network = joinStreets(grounds, { along: lengthwise, across: crosswise });
    networks.set(plan.places, network);
    return network;
};

/**
 * The sides the street of a chunk goes on by, in worlds whose streets all join up: two of a stretch, and two, three or four where
 * streets meet. None where no street runs, and undefined in any other world.
 */
export const streetArmsAt = (seed: number, chunk: ChunkCoordinates): readonly Side[] | undefined => {
    const network = networkOf(seed);
    return network && (network.get(chunkKey(chunk)) ?? []);
};

/** Whether two sides face away from each other, as the ends of a straight street do. */
const isStraight = ([one, other, ...more]: readonly Side[]): boolean => !more.length && oppositeSide[one] === other;

/** What lies at a chunk where no street runs: the railway, a park or the plot of a house. */
const landAt = (
    seed: number,
    chunk: ChunkCoordinates,
    { along, across }: { along: number; across: number },
): EstatePlace => {
    if (isRailwayRow(seed, chunk, across)) return 'railway';
    if (isWayHome(seed, chunk)) return 'green';

    const { blocks } = layoutOf(seed);
    const { greens, joined } = hillEstateConfig;
    const block = hash(seed, 'estate park', Math.floor(along / blocks.along), across);
    if (new SeededRandom(block).chance(joined.parks)) return 'green';

    const { x, z } = streetTwin(seed, chunk);
    return new SeededRandom(hash(seed, 'estate green', x, z)).chance(greens / 2) ? 'green' : 'plot';
};

/** Where a chunk lies among streets that all join up, by the `arms` of the street through it. */
const joinedPlaceAt = (seed: number, chunk: ChunkCoordinates, arms: readonly Side[]): EstatePlace => {
    const at = onStreetGrid(seed, chunk);
    if (!arms.length) return landAt(seed, chunk, at);

    const { along: lengthwise } = bearingsOf(seed);
    const isAvenue = isAvenueRow(seed, chunk, at.across);
    if (!isStraight(arms)) return isAvenue ? 'avenueCrossing' : 'crossing';
    if ((lengthwise as readonly Side[]).includes(arms[0])) return isAvenue ? 'avenue' : 'street';
    return isRailwayRow(seed, chunk, at.across) ? 'levelCrossing' : 'side';
};

export const estatePlaceAt = (seed: number, chunk: ChunkCoordinates): EstatePlace => {
    const arms = streetArmsAt(seed, chunk);
    if (arms) return joinedPlaceAt(seed, chunk, arms);

    const { x, z } = streetTwin(seed, chunk);
    const { across, along } = layoutOf(seed).blocks;
    const { along: a, across: c } = onStreetGrid(seed, chunk);
    const isOnStreet = c % across === 0;
    const isOnSide = a % along === 0;
    if (isOnStreet && isAvenueRow(seed, chunk, c)) return isOnSide ? 'avenueCrossing' : 'avenue';
    if (isOnStreet) return isOnSide ? 'crossing' : 'street';
    if (isRailwayRow(seed, chunk, c)) return isOnSide ? 'levelCrossing' : 'railway';
    if (isOnSide) return 'side';
    // Whoever gets out of bed beside an estate comes out onto ground they can leave, and whoever comes home onto ground they can enter.
    if (Math.abs(chunk.x) + Math.abs(chunk.z) <= 1 || isWayHome(seed, chunk)) return 'green';

    return new SeededRandom(hash(seed, 'estate green', x, z)).chance(hillEstateConfig.greens) ? 'green' : 'plot';
};

/**
 * Whether a door of the player's home may open off a street over the edge on `side` of `chunk`: at the end of a street, or, where
 * the streets all join up, from the patio before a house on one.
 */
export const opensHomeOn = (seed: number, chunk: ChunkCoordinates, side: Side): boolean => {
    if (!joinsStreets(journeyEditionOf(seed))) return goesOnOver(seed, chunk, side);
    return ['street', 'side', 'crossing'].includes(estatePlaceAt(seed, chunk)) && !goesOnOver(seed, chunk, side);
};

const houseRooms: ReadonlySet<ArchetypeId> = new Set(hillEstateConfig.rooms.plot);

/** Whether a room is a house of the estate in its garden, which nobody is let into. */
export const isHousePlot = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && houseRooms.has(archetype);

const greenRooms: ReadonlySet<ArchetypeId> = new Set(hillEstateConfig.rooms.green);

/** Whether a room is one of the greens of the estate, which anyone may walk on. */
export const isGreen = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && greenRooms.has(archetype);

const railRooms: ReadonlySet<ArchetypeId> = new Set([
    ...hillEstateConfig.rooms.railway,
    ...hillEstateConfig.rooms.levelCrossing,
]);

/** Whether the railway of the estate runs through a room. */
export const isRailRoom = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && railRooms.has(archetype);

const ways: ReadonlySet<EstatePlace> = new Set([
    'street',
    'side',
    'crossing',
    'avenue',
    'avenueCrossing',
    'levelCrossing',
]);
const wayRooms: ReadonlySet<ArchetypeId> = new Set([
    ...[...ways].flatMap((place) => hillEstateConfig.rooms[place]),
    hillEstateConfig.climb.room,
]);

/** Whether a room is a stretch of the estate's streets or a crossing of them, with garden walls of its own. */
export const isStreetRoom = (archetype: ArchetypeId | undefined): boolean =>
    archetype !== undefined && wayRooms.has(archetype);

/** Whether the street of a chunk goes on over the edge to its neighbour on `side`: every edge of a crossing, and both ends of a
 * street, or whichever it joins up by. */
export const goesOnOver = (seed: number, chunk: ChunkCoordinates, side: Side): boolean => {
    const arms = streetArmsAt(seed, chunk);
    if (arms) return arms.includes(side);

    const place = estatePlaceAt(seed, chunk);
    if (place === 'crossing' || place === 'avenueCrossing') return true;

    return ways.has(place) && (streetAxisAt(seed, chunk) === 'x') === (side === 'w' || side === 'e');
};

/**
 * What the estate has to say of the edge on `side` of `chunk`, by which of the two chunks it parts lie on it: `shut` round the
 * garden of a house, down both sides of the railway and where that leaves the estate, and along the garden walls of a street that
 * runs along the border; `road` where a street comes to that border, so that a way out of the estate leaves by the road and never
 * by a garden; and `door` in such a garden wall where the streets all join up, and there is one to whatever stands behind it:
 * another place, or a building among the villas (`villaBuildings.ts`). `rails` is where the railway of the streets of home goes into
 * the ground (`homeRailway.ts`).
 * Undefined for any other edge.
 */
export const estateEdge = (
    seed: number,
    chunk: ChunkCoordinates,
    side: Side,
    [isOn, isBesideOn]: readonly [boolean, boolean],
): 'shut' | 'road' | 'door' | 'rails' | undefined => {
    const beside = neighborOf(chunk, side);
    if (railwayEdge(seed, [chunk, beside]) === 'mouth') return 'rails';

    const isPlot = (each: ChunkCoordinates) => estatePlaceAt(seed, each) === 'plot';
    if ((isOn && isPlot(chunk)) || (isBesideOn && isPlot(beside))) return 'shut';
    const isAcrossRails = (estateAxis(seed) === 'x') === (side === 'n' || side === 's');
    const isRailway = (each: ChunkCoordinates) => estatePlaceAt(seed, each) === 'railway';
    if (isAcrossRails && ((isOn && isRailway(chunk)) || (isBesideOn && isRailway(beside)))) return 'shut';
    if (isOn === isBesideOn) return undefined;

    const [inside, way]: [ChunkCoordinates, Side] = isOn ? [chunk, side] : [beside, oppositeSide[side]];
    if (isRailway(inside)) return 'shut';
    if (!ways.has(estatePlaceAt(seed, inside))) return undefined;
    if (goesOnOver(seed, inside, way)) return 'road';

    const { doors } = hillEstateConfig.joined;
    const isBuilding = villaDoorOn(seed, neighborOf(inside, way), oppositeSide[way]);
    if (isBuilding !== undefined) return isBuilding ? 'door' : 'shut';

    const hasDoor =
        joinsStreets(journeyEditionOf(seed)) &&
        estatePlaceAt(seed, inside) !== 'levelCrossing' &&
        hashUnit(seed, 'street door', inside.x, inside.z, way) < doors;
    return hasDoor ? 'door' : 'shut';
};

/** The axis the street of a chunk runs along: the estate's own, or across it on a street that joins two others or crosses the railway. */
export const streetAxisAt = (seed: number, coordinates: ChunkCoordinates): Axis => {
    const isSide = ['side', 'levelCrossing'].includes(estatePlaceAt(seed, coordinates));
    return isSide === (estateAxis(seed) === 'x') ? 'z' : 'x';
};

/**
 * Whether the street of a chunk climbs to the higher ground `raised` tells of, its neighbours that lie higher and by how much:
 * where only the street's own next stretch does, and no further up than a street can climb in one.
 */
export const climbsAsStreet = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    raised: readonly { side: Side; rise: number }[],
): boolean => {
    if (zone !== hillEstateConfig.zone || !liesOnEstate(seed, coordinates) || raised.length !== 1) return false;
    if (!['street', 'side', 'avenue'].includes(estatePlaceAt(seed, coordinates))) return false;

    const [{ side, rise }] = raised;
    const ends: readonly Side[] = streetAxisAt(seed, coordinates) === 'x' ? ['w', 'e'] : ['n', 's'];
    return (
        ends.includes(side) && rise <= hillEstateConfig.climb.most && liesOnEstate(seed, neighborOf(coordinates, side))
    );
};

/** `odds` for a new chunk of `zone`: on an estate only the rooms of its place on the plan, and none of them anywhere else. */
export const estateOdds = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    odds: RoomOdds,
): { isEstate: boolean; odds: RoomOdds } => {
    if (zone !== hillEstateConfig.zone) return { isEstate: false, odds };

    const here: readonly ArchetypeId[] = hillEstateConfig.rooms[estatePlaceAt(seed, coordinates)];
    const own = Object.entries(odds).filter(([id]) => here.includes(id as ArchetypeId));
    if (liesOnEstate(seed, coordinates) && own.some(([, weight]) => weight > 0))
        return { isEstate: true, odds: Object.fromEntries(own) };

    return {
        isEstate: false,
        odds: Object.fromEntries(Object.entries(odds).filter(([id]) => !isEstateRoom(id as ArchetypeId))),
    };
};

/** `odds` for a room of a dead end, which keeps to no plan: in worlds that shut their gardens, no street or house stands there with a way in. */
export const oddsOffStreet = (seed: number, odds: RoomOdds): RoomOdds => {
    if (!shutsGardens(journeyEditionOf(seed))) return odds;

    const isOffStreet = (id: string) => !isEstateRoom(id as ArchetypeId) || isGreen(id as ArchetypeId);
    return Object.fromEntries(Object.entries(odds).filter(([id]) => isOffStreet(id)));
};

/** Nothing parts two rooms of an estate but what they build themselves: the streets run on, and so do the gardens. */
export const estateEdgeOdds = (
    seed: number,
    zone: ZoneId,
    chunks: readonly [ChunkCoordinates, ChunkCoordinates],
): EdgeOdds | undefined =>
    zone === hillEstateConfig.zone && chunks.every((chunk) => liesOnEstate(seed, chunk)) ? { open: 1 } : undefined;

const summered = new WeakMap<ZoneDefinition, ZoneDefinition>();

/** `zone` as it is over an estate, in the light of the summer. The same zone always gives the same object. */
export const inSummer = (zone: ZoneDefinition): ZoneDefinition => {
    const known = summered.get(zone);
    if (known) return known;

    const summer: ZoneDefinition = { ...zone, atmosphere: { ...zone.atmosphere, ...hillEstateConfig.summer } };
    summered.set(zone, summer);
    return summer;
};
