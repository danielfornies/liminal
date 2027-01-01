import { floorMod } from '../shared/math';
import { recordOf, typedEntries, typedKeys } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import { type ChunkCoordinates, oppositeSide, type Side, type ZoneId } from '../types/world';
import { chunkKey, neighborOf } from '../world/chunkKeys';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { elevationConfig } from './elevation';
import { estateAxis, estateBlocksOf, estatePlaceAt, liesOnEstate, onStreetGrid } from './hillEstate';
import { hasHomeHill, homeHillAt } from './homeHill';
import { homeStreetsAt, type JourneyPlan, journeyEditionOf, journeyPlan, laysVillaBuildings } from './journey';
import { raisedHeightOf } from './standingHeights';
import { bedroomConfig, worldConfig } from './worldConfig';

/** A kind of building: how likely, how many plots it takes along its street, and whether its rooms lie a storey under it, down a stair. */
type BuildingKind = { weight: number; long: readonly [number, number]; isCellar?: true };

/**
 * The buildings among the villas: on a plot or a few between two streets of the estate, where a house would be, something else
 * with its door open. It is gone into from the one street and out of on the next, so it is a way on, and another place as well.
 */
export const villaBuildingConfig = {
    /** The share of the blocks between two side streets that hold one. */
    share: 0.5,
    /** How far from the front door of home the first may stand, in chunks. */
    fromHome: 3,
    /**
     * How high a room may stand over its street, in metres, or it would tower over the roof its building shows there, and the
     * rooms that always would.
     */
    roof: 5.2,
    tooTall: ['grandFlight', 'stairHall', 'spiralHall'],
    /** The odds of a door more, in each of its plots that has none yet. */
    moreDoors: 0.25,
    kinds: {
        /** A garage for the cars that nobody has seen on the street. */
        parking: { weight: 1.3, long: [1, 3] },
        /** The bar, which has more machines in it than it had from outside. */
        arcade: { weight: 1.2, long: [1, 2] },
        /** A shop that sells furniture, to go by the window. */
        furnitureStore: { weight: 0.9, long: [1, 2] },
        /** Down a stair: a club, the corridors behind everything, and water. */
        club: { weight: 0.9, long: [1, 2], isCellar: true },
        service: { weight: 0.6, long: [1, 2], isCellar: true },
        poolrooms: { weight: 0.6, long: [1, 3], isCellar: true },
    },
} as const satisfies {
    share: number;
    fromHome: number;
    moreDoors: number;
    roof: number;
    tooTall: readonly ArchetypeId[];
    kinds: Partial<Record<ZoneId, BuildingKind>>;
};

type BuildingZone = keyof typeof villaBuildingConfig.kinds;

/** A building among the villas: what it is, the plot whose ground all of it stands by, and the edges its doors are in, by plot and side. */
export type VillaBuilding = {
    zone: BuildingZone;
    first: ChunkCoordinates;
    isCellar: boolean;
    doors: ReadonlySet<string>;
};

const doorKey = (plot: ChunkCoordinates, side: Side): string => `${chunkKey(plot)} ${side}`;

/** Every plot of the buildings of the worlds walked lately, by the lie of their land. */
const known = new WeakMap<JourneyPlan['places'], Map<string, VillaBuilding>>();

/** The sides of a plot that the two streets it lies between run by. */
const streetSides = (seed: number): readonly [Side, Side] => (estateAxis(seed) === 'x' ? ['n', 's'] : ['w', 'e']);

const layBuilding = (
    seed: number,
    plots: readonly ChunkCoordinates[],
    zone: BuildingZone,
    random: SeededRandom,
): VillaBuilding | undefined => {
    const isOnStreet = (plot: ChunkCoordinates, side: Side) => {
        const beyond = neighborOf(plot, side);
        return liesOnEstate(seed, beyond) && ['street', 'avenue'].includes(estatePlaceAt(seed, beyond));
    };
    const isPastEstate = (plot: ChunkCoordinates, side: Side) => !liesOnEstate(seed, neighborOf(plot, side));
    const [first, last] = [plots[0], plots[plots.length - 1]];
    // In at one end and out at the other, so that whoever goes through has been somewhere.
    const through = random.shuffle(
        streetSides(seed).flatMap((side) => [
            { in: doorKey(first, side), plot: first, side, out: last },
            { in: doorKey(last, side), plot: last, side, out: first },
        ]),
    );
    const way = through.find(
        ({ plot, side, out }) =>
            isOnStreet(plot, side) && (isOnStreet(out, oppositeSide[side]) || isPastEstate(out, oppositeSide[side])),
    );
    if (!way) return undefined;

    const more = plots.flatMap((plot) =>
        streetSides(seed)
            .filter(() => random.chance(villaBuildingConfig.moreDoors))
            .map((side) => doorKey(plot, side)),
    );
    const { isCellar }: BuildingKind = villaBuildingConfig.kinds[zone];
    return {
        zone,
        first,
        isCellar: isCellar === true,
        doors: new Set([way.in, doorKey(way.out, oppositeSide[way.side]), ...more]),
    };
};

/** Whether a plot lies on the slope of the hill of home (`homeHill.ts`). */
const isOnSlope = (seed: number, plot: ChunkCoordinates): boolean => {
    if (!hasHomeHill(seed) || homeStreetsAt(seed, plot) !== 'leaving') return false;

    const { chunkSize: size } = worldConfig;
    return homeHillAt(seed, [(plot.x + 0.5) * size, (plot.z + 0.5) * size]) > 0;
};

/** Whether a plot is the last of the slope, with the avenue at its foot: a building there would tilt the ground the avenue lies on. */
const isOverAvenue = (seed: number, plot: ChunkCoordinates): boolean =>
    isOnSlope(seed, plot) &&
    streetSides(seed).some((side) => {
        const beyond = neighborOf(plot, side);
        return liesOnEstate(seed, beyond) && estatePlaceAt(seed, beyond) === 'avenue';
    });

/** Every plot of every building of a world, by the blocks its streets part the estate into. */
const buildingsOf = (seed: number, { places }: JourneyPlan): Map<string, VillaBuilding> => {
    const { share, fromHome, kinds } = villaBuildingConfig;
    const { house } = bedroomConfig;
    const blocks = new Map<string, { along: number; plot: ChunkCoordinates }[]>();
    for (const [key, { deadEnd }] of places) {
        const [x, z] = key.split(',').map(Number);
        const plot = { x, z };
        const isNearHome = Math.abs(x - house.x) + Math.abs(z - house.z) < fromHome;
        if (deadEnd !== undefined || isNearHome || !liesOnEstate(seed, plot)) continue;
        if (estatePlaceAt(seed, plot) !== 'plot' || isOverAvenue(seed, plot)) continue;

        const at = onStreetGrid(seed, plot);
        const block = `${Math.floor(at.along / estateBlocksOf(seed).along)},${at.across}`;
        // The streets of home come again on the way back, by the same numbers, a long way off from where they were.
        const region = `${block} ${homeStreetsAt(seed, plot) ?? 'estate'}`;
        const plots = blocks.get(region) ?? [];
        plots.push({ along: at.along, plot });
        blocks.set(region, plots);
    }
    const buildings = new Map<string, VillaBuilding>();
    for (const [region, plots] of blocks) {
        const [block] = region.split(' ');
        if (hashUnit(seed, 'villa building', block) >= share) continue;

        const random = new SeededRandom(hash(seed, 'villa building', block, 'plan'));
        const zone = random.weighted(recordOf(typedKeys(kinds), (kind) => kinds[kind].weight));
        const start = random.integer(1, estateBlocksOf(seed).along - 1);
        const inRow = plots.sort((a, b) => a.along - b.along);
        const from = Math.max(
            0,
            inRow.findIndex(({ along }) => floorMod(along, estateBlocksOf(seed).along) >= start),
        );
        const most = random.integer(kinds[zone].long[0], kinds[zone].long[1]);
        // On the slope of a hill it is one plot long, or its floor would be too far over the street at one end, and under it at the other.
        const long = inRow[from] && isOnSlope(seed, inRow[from].plot) ? 1 : most;
        const taken = inRow.slice(from, from + long).filter(({ along }, index) => along === inRow[from].along + index);
        const building = layBuilding(
            seed,
            taken.map(({ plot }) => plot),
            zone,
            random,
        );
        if (building) for (const { plot } of taken) buildings.set(chunkKey(plot), building);
    }
    return buildings;
};

/** The building a plot of the estate belongs to, or undefined where a house stands there, or nothing. */
export const villaBuildingAt = (seed: number, plot: ChunkCoordinates): VillaBuilding | undefined => {
    if (!laysVillaBuildings(journeyEditionOf(seed))) return undefined;

    const plan = journeyPlan(seed);
    let buildings = known.get(plan.places);
    if (!buildings) {
        buildings = buildingsOf(seed, plan);
        known.set(plan.places, buildings);
    }
    return buildings.get(chunkKey(plot));
};

/** `odds` for a room of a building among the villas: none that would stand out over its roof, unless there are no others. */
export const underVillaRoof = (seed: number, plot: ChunkCoordinates, zone: ZoneId, odds: RoomOdds): RoomOdds => {
    const building = villaBuildingAt(seed, plot);
    if (building?.zone !== zone) return odds;

    const { roof, tooTall } = villaBuildingConfig;
    const most = roof + (building.isCellar ? elevationConfig.storey : 0);
    const isLow = ([id]: [ArchetypeId, number | undefined]) =>
        !(tooTall as readonly ArchetypeId[]).includes(id) && (raisedHeightOf(id) ?? 0) <= most;
    const low = typedEntries(odds).filter(isLow);
    return low.some(([, weight]) => (weight ?? 0) > 0) ? Object.fromEntries(low) : odds;
};

/** Whether the building on `plot` has a door in its wall on `side`, or undefined where none stands there. */
export const villaDoorOn = (seed: number, plot: ChunkCoordinates, side: Side): boolean | undefined =>
    villaBuildingAt(seed, plot)?.doors.has(doorKey(plot, side));
