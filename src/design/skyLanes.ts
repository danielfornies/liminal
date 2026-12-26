import { clamp } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { SkyCrossing } from '../types/chunk';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { chunkKey } from '../world/chunkKeys';
import type { ArchetypeId } from './archetypes';
import { elevationConfig, landHeight } from './elevation';
import { bandPointAt, headingAt, journeyPlan, laysSkySwells, middleAt } from './journey';
import { plainWays, skyLineConfig } from './skyLines';
import { worldConfig } from './worldConfig';

/**
 * The ways over the clouds as two lanes far apart, one to either side of the walk's middle line and running the way
 * it runs, with open air between them. A room opens wherever a lane crosses its border, so a lane never comes to a
 * dead end, never turns back, and never meets another but over a bridge. Lengths are in chunks.
 */
export const skyLaneConfig = {
    /** How far apart the two lanes run, and how far either swings from side to side, over what length. */
    apart: 2.8,
    swing: { amplitude: 0.3, wavelength: 9 },
    /** A bridge joins the two lanes once every this many rooms along the walk, in the worlds whose lanes step from level to level. */
    bridgeEvery: 9,
    /**
     * In the worlds whose lanes run in long slopes: the first bridge and the last stand this far from either end of the
     * walk, and the others evenly between, about so many rooms apart. So there is always another way round, and still
     * hardly ever more than one to choose.
     */
    bridges: { fromEnds: 0.7, apart: 5 },
    /** Both lanes keep to one level for this long, then step up or down together. */
    levelFor: 9,
    /** Where a walk begins over the clouds, level with the home, they climb this far, in metres, once every so many rooms. */
    climbs: { by: 13.5, every: 1.5 },
    /** The least a lane keeps from the corners of the rooms it crosses, in metres. */
    clearOfCorners: 1.7,
    /** How much rarer a room with something standing where the ways meet comes up where a lane only runs through. */
    alongTheWay: 0.05,
} as const;

/** The open sky between the lanes, in each zone over the clouds. */
export const openSkies = { skyway: 'openSky', fallenSky: 'stormSky' } as const satisfies Partial<
    Record<ZoneId, ArchetypeId>
>;

/** Where a lane comes to a built place far below it: a tower to climb inside, and slides falling round it to the door. */
export const laneChutes = { skyway: 'skyChute', fallenSky: 'stormChute' } as const satisfies Partial<
    Record<ZoneId, ArchetypeId>
>;

/** The odds of each room a lane only runs through: nearly always the plain way, seldom something standing in it. */
export const alongTheWay = (odds: Partial<Record<ArchetypeId, number>>): Partial<Record<ArchetypeId, number>> =>
    Object.fromEntries(
        Object.entries(odds).map(([id, weight]) => [
            id,
            Object.values<string>(plainWays).includes(id) ? weight : (weight ?? 0) * skyLaneConfig.alongTheWay,
        ]),
    );

type LanePlace = { lane: number; bridge: number };

/** The places already worked out in each journey, by the corner of the rooms they lie at. */
const known = new WeakMap<object, Map<string, LanePlace>>();

/** Which lane a corner between rooms lies past, counted across the walk from its left edge, and which bridge, along it. */
const lanesAt = (seed: number, corner: ChunkCoordinates): LanePlace => {
    const { spine } = journeyPlan(seed);
    const places = known.get(spine) ?? new Map<string, LanePlace>();
    known.set(spine, places);
    const key = chunkKey(corner);
    const place = places.get(key) ?? placeLanes(seed, corner);
    places.set(key, place);
    return place;
};

const placeLanes = (seed: number, corner: ChunkCoordinates): LanePlace => {
    const { apart, swing } = skyLaneConfig;
    const { along, across } = bandPointAt(seed, corner);
    const swung = swing.amplitude * valueNoise(along / swing.wavelength, 0.5, hash(seed, 'sky lanes'));
    return { lane: (across + swung) / apart + 0.5, bridge: bridgesBy(seed, along) };
};

/** How many bridges between the lanes the walk has passed `along` it, a whole number at each. */
const bridgesBy = (seed: number, along: number): number => {
    const { bridgeEvery, bridges } = skyLaneConfig;
    const { edition, length } = journeyPlan(seed);
    if (!laysSkySwells(edition)) return along / bridgeEvery + 0.5;

    const span = length - 2 * bridges.fromEnds;
    const between = span / Math.max(1, Math.round(span / bridges.apart));
    return (along - bridges.fromEnds) / between + 1;
};

/** Where a line between two corners passes a whole number, as a share of the way, and that number. */
const passes = (from: number, to: number): { at: number; whole: number } | undefined => {
    const whole = Math.max(Math.floor(from), Math.floor(to));
    return Math.floor(from) === Math.floor(to) ? undefined : { at: (whole - from) / (to - from), whole };
};

/** Where a lane, or a bridge between the two, crosses the border between two neighbouring rooms of the walk, if one does. */
export const skyCrossing = (seed: number, a: ChunkCoordinates, b: ChunkCoordinates): SkyCrossing | undefined => {
    const [x, z] = [Math.max(a.x, b.x), Math.max(a.z, b.z)];
    const other = a.x === b.x ? { x: x + 1, z } : { x, z: z + 1 };
    const [from, to] = [lanesAt(seed, { x, z }), lanesAt(seed, other)];
    const { clearOfCorners } = skyLaneConfig;
    const { chunkSize } = worldConfig;
    const alongOf = (at: number) => clamp(at * chunkSize, clearOfCorners, chunkSize - clearOfCorners);
    const [hx, hz] = headingAt(seed, { x: (x + other.x) / 2, z: (z + other.z) / 2 });
    const lane = passes(from.lane, to.lane);
    if (lane && (lane.whole === 0 || lane.whole === 1)) return { along: alongOf(lane.at), heading: [hx, hz] };

    const bridge = passes(from.bridge, to.bridge);
    if (!bridge) return undefined;

    const between = from.lane + (to.lane - from.lane) * bridge.at;
    return between > 0 && between < 1 ? { along: alongOf(bridge.at), heading: [-hz, hx] } : undefined;
};

/** How far along the walk the level both lanes have at `along` begins. */
export const laneStepAt = (along: number): number =>
    Math.floor(along / skyLaneConfig.levelFor) * skyLaneConfig.levelFor;

/** The level both lanes keep `along` the walk: well over the land under its middle, and one level for many rooms at a time. */
export const laneLevel = (seed: number, along: number): number => {
    const { levelFor, apart } = skyLaneConfig;
    const from = laneStepAt(along);
    const heights = [0, 0.5, 1].flatMap((share) => {
        const { x, z } = middleAt(seed, from + share * levelFor);
        const [hx, hz] = headingAt(seed, { x, z });
        return [-apart / 2, apart / 2].map((side) =>
            landHeight(seed, [(x - hz * side) * worldConfig.chunkSize, (z + hx * side) * worldConfig.chunkSize]),
        );
    });
    const land = Math.max(...heights);
    return Math.round((land + skyLineConfig.altitude) / elevationConfig.storey) * elevationConfig.storey;
};

/** The most the level of the lanes may be so many rooms on from where a walk begins over the clouds. */
export const climbedBy = (rooms: number): number => {
    const { by, every } = skyLaneConfig.climbs;
    return by * Math.max(0, Math.floor(rooms / every));
};
