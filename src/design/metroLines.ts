import { onAxis } from '../shared/geometry';
import { clamp, floorMod, lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { Axis } from '../types/geometry';
import type { MoodOdds } from '../types/moods';
import type { ChunkCoordinates, ChunkRecord } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import type { RoomOdds } from './archetypes';
import { keepsToPlace } from './belongings';
import { elevationConfig } from './elevation';
import { estateAxis } from './hillEstate';
import { homeRailway, homeRailwayConfig, railTunnelAt } from './homeRailway';
import { journeyEditionOf, laysDepots, laysLongPassages, laysModernStations } from './journey';
import { depotConfig } from './metroDepots';
import { strangenessAt } from './strangeness';
import { type EdgeOdds, worldConfig } from './worldConfig';

/**
 * How the metro is laid. Each floor of it is ruled into rows. Two rows side by side are lines, their tunnels running on
 * through room after room, and the third holds what lies behind their doors. Every so far along, the tunnels of a floor
 * come to a station together. Some floors are no line at all but a depot (`metroDepots.ts`). Between stations a tunnel swings slowly aside and back, so nobody sees from one to the next.
 * Lengths along a line are in chunks.
 */
export const metroLineConfig = {
    /** Rows to a repeat, the last of them the rooms behind the doors. */
    rows: 3,
    /** From one station to the next, and how much of that the station takes. */
    every: 7,
    platforms: 2,
    /** The furthest a tunnel swings aside between two stations, in metres. */
    swings: 2.6,
    /** What each part of a floor is built of. */
    rooms: {
        tunnel: { metroTunnel: 1 },
        platform: { metroPlatform: 1 },
        behind: { metroPassage: 2, metroRelayRoom: 3, metroShelter: 1.6 },
        walk: { metroWalk: 1.2, metroSplit: 1 },
        concourse: { metroTicketHall: 4, metroPassage: 1.4 },
        depot: { metroDepot: 1 },
    },
    /**
     * The passages people change trains by: the odds that the rooms behind a stretch of the lines are one, all the way from station
     * to station, and how far it swings aside on the way, in metres, so that nobody in it ever sees its end.
     */
    walks: { odds: 0.62, swings: [2.9, 3.6], wavers: 0.9 },
    /** The share of rooms on a line that climb to another floor of the metro where one lies higher beside them. */
    climbs: 0.12,
    /** The ways out of the side of a tunnel, off a platform, and between the rooms behind. */
    beside: {
        tunnel: { wall: 0.58, door: 0.42 },
        platform: { wall: 0.25, door: 0.75 },
        behind: { wall: 0.3, door: 0.7 },
        walk: { wall: 0.82, door: 0.18 },
        /** Where a passage comes out at a station. */
        concourse: { wide: 1 },
        /** From one shed of a depot into the next: across its tracks where nothing stands on them, or by a door behind a train. */
        crossing: { wide: 1 },
        depot: { wall: 0.86, door: 0.14 },
    },
    /** The odds that the lines of a floor were given up and lived in, where the world is plausible, and how many more where it frays. */
    dark: { from: 0.26, fraying: 0.4 },
    /** The odds that a floor still in use is tiled green rather than cream and red. */
    green: 0.4,
    /** The odds, out of those left, that it is the white tile and broken mosaic of a city by the sea. */
    mosaic: 0.35,
    /** The odds that a floor still in use was built lately, before any of those. */
    modern: 0.3,
    finishes: { cream: 0, green: 1, dark: 2, mosaic: 3, modern: 4 },
    darkMoods: { creepy: 3, menacing: 2.4, eerie: 2.4, melancholy: 1 },
    moods: { lonely: 3, melancholy: 2, solitary: 2, eerie: 1.6, curious: 1, creepy: 0.5 },
} as const satisfies {
    rooms: Record<string, RoomOdds>;
    beside: Record<string, EdgeOdds>;
    darkMoods: MoodOdds;
    moods: MoodOdds;
    [key: string]: unknown;
};

type Part = keyof typeof metroLineConfig.rooms;

/** Where a chunk lies on its floor of the metro. */
export type MetroPlace = {
    /** The way the lines of its floor run. */
    axis: Axis;
    part: Part;
    /** Which stretch from one station to the next it lies on, named alike by every row of the floor. */
    stretch: number;
    /** How many chunks past the beginning of the station that stretch begins with. */
    past: number;
    /** The row of the floor it lies in. */
    row: number;
    /** Whether its tunnel does not swing, as on from the mouth it comes in by. */
    isStraight?: true;
};

/** The floor of the metro a chunk lies on, known by a cell. The line that runs on from the railway of the streets of home is a floor of its own. */
const floorOf = (seed: number, { x, z }: ChunkCoordinates): { cell: ChunkCoordinates; point: ChunkCoordinates } => {
    const first = railTunnelAt(seed, { x, z }) && homeRailway(seed)?.tunnel?.first;
    if (first) return { cell: { x: first.x + railFloor, z: first.z + railFloor }, point: first };

    return voronoiCell(x + 0.5, z + 0.5, elevationConfig.profiles.metro.wing, hash(seed, 'wings', 'metro'));
};

/** Far enough off for no other floor to go by the same cell. */
const railFloor = 100_000;

/** Where a room of the line that runs on from the railway lies on it: straight under the ground, and then a station. */
const railPlaceAt = (seed: number, chunk: ChunkCoordinates): MetroPlace | undefined => {
    const room = railTunnelAt(seed, chunk);
    const tunnel = homeRailway(seed)?.tunnel;
    if (!room || !tunnel) return undefined;

    const { every, platforms } = metroLineConfig;
    const axis = estateAxis(seed);
    const [along, across] = onAxis(axis, chunk.x, chunk.z);
    const [mouth] = onAxis(axis, tunnel.first.x, tunnel.first.z);
    const isOnward = tunnel.onward === 'e' || tunnel.onward === 's';
    const { station } = homeRailwayConfig;
    const begins = isOnward ? mouth + station : mouth - station - platforms + 1;
    const past = floorMod(along - begins, every);
    const isStation = past < platforms;
    return {
        axis,
        part: room.isBehind ? (isStation ? 'concourse' : 'behind') : isStation ? 'platform' : 'tunnel',
        stretch: hash(tunnel.first.x, tunnel.first.z, Math.floor((along - begins) / every)),
        past,
        row: across,
        ...(room.index < station ? { isStraight: true as const } : {}),
    };
};

/** Whether the row behind a stretch of the lines is one long passage. */
const isWalk = (seed: number, stretch: number, row: number): boolean =>
    laysLongPassages(journeyEditionOf(seed)) && hashUnit(seed, 'metro walk', stretch, row) < metroLineConfig.walks.odds;

/** Where on its floor of the metro a chunk lies, wherever it is asked for. */
export const metroPlaceAt = (seed: number, coordinates: ChunkCoordinates): MetroPlace => {
    const onRailway = railPlaceAt(seed, coordinates);
    if (onRailway) return onRailway;

    const { cell } = floorOf(seed, coordinates);
    const random = new SeededRandom(hash(seed, 'metro floor', cell.x, cell.z));
    const { rows, every, platforms } = metroLineConfig;
    const axis = random.pick(['x', 'z'] as const);
    const [rowsOn, stopsOn] = [random.integer(0, rows - 1), random.integer(0, every - 1)];
    const [along, across] = onAxis(axis, coordinates.x, coordinates.z);
    if (laysDepots(journeyEditionOf(seed)) && hashUnit(seed, 'metro depot', cell.x, cell.z) < depotConfig.odds) {
        const { berth } = depotConfig;
        const stretch = hash(cell.x, cell.z, Math.floor((along + stopsOn) / berth));
        return { axis, part: 'depot', stretch, past: floorMod(along + stopsOn, berth), row: across };
    }
    const past = floorMod(along + stopsOn, every);
    const isStation = past < platforms;
    const isBehind = floorMod(across + rowsOn, rows) === rows - 1;
    const stretch = hash(cell.x, cell.z, Math.floor((along + stopsOn) / every));
    const behind = isWalk(seed, stretch, across) ? 'walk' : 'behind';
    return {
        axis,
        part: isBehind ? (isStation ? 'concourse' : behind) : isStation ? 'platform' : 'tunnel',
        stretch,
        past,
        row: across,
    };
};

/** How far aside a tunnel lies `along` metres into its chunk, across its line: not at all at a station. */
export const metroSwing = (seed: number, place: MetroPlace, along: number): number => {
    if (place.isStraight || place.part === 'depot') return 0;

    const most = (hashUnit(seed, 'metro swing', place.stretch) * 2 - 1) * metroLineConfig.swings;
    return most * Math.sin(Math.PI * shareOf(place, along)) ** 2;
};

/** How far along its stretch a room between two stations lies `along` metres in, from 0 to 1. */
const shareOf = ({ past }: MetroPlace, along: number): number => {
    const { every, platforms } = metroLineConfig;
    return clamp((past - platforms + along / worldConfig.chunkSize) / (every - platforms), 0, 1);
};

/** How far aside a long passage lies `along` metres into its chunk: down the middle only where it comes out at a station. */
export const walkSwing = (seed: number, place: MetroPlace, along: number): number => {
    const { swings, wavers } = metroLineConfig.walks;
    const share = shareOf(place, along);
    const [hand, most, second] = ['hand', 'most', 'second'].map((of) =>
        hashUnit(seed, 'metro walk', of, place.stretch, place.row),
    );
    const bow = lerp(...swings, most) * Math.sin(Math.PI * share) ** 2;
    return (hand < 0.5 ? -1 : 1) * bow + (second * 2 - 1) * wavers * Math.sin(2 * Math.PI * share) ** 2;
};

/** How far in from the stations a room of a long passage lies: 0 beside one, 1 midway between two. */
export const walkDepth = (place: MetroPlace): number => 1 - Math.abs(2 * shareOf(place, worldConfig.chunkSize / 2) - 1);

const isLine = (part: Part): boolean => part === 'tunnel' || part === 'platform';

/**
 * How two chunks of one floor meet: a line runs on `through` them, or one lies beside the other, by the part of the floor a
 * way out would leave. Undefined for chunks of two floors.
 */
export const metroWay = (
    seed: number,
    [a, b]: readonly [ChunkCoordinates, ChunkCoordinates],
): 'through' | keyof typeof metroLineConfig.beside | undefined => {
    const [one, other] = [floorOf(seed, a).cell, floorOf(seed, b).cell];
    if (one.x !== other.x || one.z !== other.z) return undefined;

    const [here, there] = [metroPlaceAt(seed, a), metroPlaceAt(seed, b)];
    const isAlong = (a.z === b.z ? 'x' : 'z') === here.axis;
    if (isAlong) {
        if (isLine(here.part) || here.part === 'depot') return 'through';

        const walks = [here, there].filter(({ part }) => part === 'walk').length;
        return walks === 2 ? 'through' : walks === 1 ? 'concourse' : 'behind';
    }
    if (here.part === 'depot') return here.past ? 'depot' : 'crossing';
    if (here.part === 'walk' || there.part === 'walk') return 'walk';

    return here.past < metroLineConfig.platforms || there.past < metroLineConfig.platforms ? 'platform' : 'tunnel';
};

const runsOn = (part: Part): boolean => isLine(part) || part === 'walk';

/**
 * Whether a room of the metro leaves a higher floor of it beside it alone: a line runs on under a floor above it, and the way up
 * is mostly from the rooms behind.
 */
export const keepsToLine = (seed: number, coordinates: ChunkCoordinates): boolean =>
    metroPlaceAt(seed, coordinates).part === 'depot' ||
    (runsOn(metroPlaceAt(seed, coordinates).part) &&
        hashUnit(seed, 'metro climbs', coordinates.x, coordinates.z) >= metroLineConfig.climbs);

/** The rooms of a chunk's part of its floor, out of those that may stand there by `odds`; undefined where none may. */
export const metroRoomOdds = (seed: number, coordinates: ChunkCoordinates, odds: RoomOdds): RoomOdds | undefined => {
    const { part, past } = metroPlaceAt(seed, coordinates);
    const rooms = typedEntries(metroLineConfig.rooms[part] as RoomOdds).filter(
        // A passage that has just come together again goes on as one for a while before it parts.
        ([id]) => (odds[id] ?? 0) > 0 && (id !== 'metroSplit' || past % 2 === 1),
    );
    return rooms.length ? Object.fromEntries(rooms) : undefined;
};

/** The finish of the floor of the metro a chunk lies on: tiled and kept, or given up and lived in, the likelier where the world frays. */
export const metroFinishAt = (seed: number, coordinates: ChunkCoordinates): number => {
    const { cell, point } = floorOf(seed, coordinates);
    const { dark, modern, green, mosaic, finishes } = metroLineConfig;
    const { chunkSize } = worldConfig;
    const strangeness = strangenessAt(seed, [point.x * chunkSize, point.z * chunkSize]);
    if (hashUnit(seed, 'metro dark', cell.x, cell.z) < dark.from + dark.fraying * strangeness) return finishes.dark;

    const isLate = hashUnit(seed, 'metro built lately', cell.x, cell.z) < modern;
    if (isLate && laysModernStations(journeyEditionOf(seed))) return finishes.modern;

    const tiled = hashUnit(seed, 'metro tiles', cell.x, cell.z);
    if (tiled < green) return finishes.green;
    return tiled < green + mosaic ? finishes.mosaic : finishes.cream;
};

/** The odds of each mood along the lines a chunk lies on, darker where they were given up. */
export const metroMoods = (seed: number, coordinates: ChunkCoordinates): MoodOdds =>
    metroFinishAt(seed, coordinates) === metroLineConfig.finishes.dark
        ? metroLineConfig.darkMoods
        : metroLineConfig.moods;

/**
 * Whether a room is of a floor of the metro built lately, and built so all through: its escalators, stairs and passages too, and not only
 * its platforms and its hall.
 */
export const isModernThrough = ({ record, worldSeed }: { record: ChunkRecord; worldSeed: number }): boolean =>
    record.zone === 'metro' && record.finish === metroLineConfig.finishes.modern && keepsToPlace({ worldSeed });
