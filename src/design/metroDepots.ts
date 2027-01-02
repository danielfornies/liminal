import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Side } from '../types/world';
import type { MetroPlace } from './metroLines';

/**
 * The depots of the metro: whole floors of it where the trains were left. Sheds three tracks wide lie side by side, and run on through
 * room after room. Every so far along, all the tracks of a floor are clear together, and there a way goes across them from shed to shed.
 * Between two such crossings each track has room for a train of five cars, a car to a room, and has one or has none.
 */
export const depotConfig = {
    /** The share of the metro's floors that are one. */
    odds: 0.24,
    /** From one crossing to the next, in rooms, the crossing among them. */
    berth: 6,
    /** Tracks to a shed, and how far apart their middles lie, in metres. */
    tracks: 3,
    apart: 5,
    /** How many cars stand on a track, by their odds. */
    cars: { none: 0.3, three: 0.18, four: 0.26, five: 0.26 },
    /** The share of trains somebody has left open from end to end, and of those, the ones still lit. */
    open: 0.4,
    lit: 0.6,
    /** The share of tracks with a pit under them for whoever works beneath a train. */
    pits: 0.62,
} as const;

/** What a room of a depot says of itself by its `variant`: that it may hold trains, or is kept clear, as by the end of a shed. */
export const depotRooms = { holding: 1, clear: 2 } as const;

/** A train on a track: its first room past the crossing and its last, and whether it stands open, and is lit. */
type Train = { from: number; to: number; isOpen: boolean; isLit: boolean };

const lengths = { none: 0, three: 3, four: 4, five: 5 } as const;

const trackStream = (seed: number, { stretch, row }: MetroPlace, track: number, what: string): number =>
    hash(seed, 'depot', what, stretch, row * depotConfig.tracks + track);

/** The train on a track between two crossings, if it has one. */
const trainOn = (seed: number, place: MetroPlace, track: number): Train | undefined => {
    const random = new SeededRandom(trackStream(seed, place, track, 'train'));
    const length = lengths[random.weighted(depotConfig.cars)];
    const from = 1 + random.integer(0, depotConfig.berth - 1 - length);
    const isOpen = random.chance(depotConfig.open);
    const isLit = random.chance(depotConfig.lit);
    return length ? { from, to: from + length - 1, isOpen, isLit: isOpen && isLit } : undefined;
};

/** Whether a track has a pit under it from crossing to crossing. */
export const hasPit = (seed: number, place: MetroPlace, track: number): boolean =>
    place.past > 0 && hashUnit(trackStream(seed, place, track, 'pit')) < depotConfig.pits;

/** A car in a room: whether another is coupled on at either end, and whether its train stands open and is lit. */
export type DepotCar = { isJoined: readonly [boolean, boolean]; isOpen: boolean; isLit: boolean };

/** The car that stands on a track in a room, its ends by the sides the track leaves the room by. */
export const carOn = (
    { worldSeed, record, edges }: ChunkInfo,
    place: MetroPlace,
    track: number,
    ends: readonly [Side, Side],
): DepotCar | undefined => {
    const train = trainOn(worldSeed, place, track);
    const isClear = record.variant === depotRooms.clear || ends.some((side) => edges[side].shape.kind !== 'open');
    if (!train || isClear || place.past < train.from || place.past > train.to) return undefined;

    const isCoupled = (side: Side): boolean => {
        const { shape, neighbor } = edges[side];
        return shape.kind === 'open' && neighbor.archetype === 'metroDepot' && neighbor.variant !== depotRooms.clear;
    };
    return {
        isJoined: [place.past > train.from && isCoupled(ends[0]), place.past < train.to && isCoupled(ends[1])],
        isOpen: train.isOpen,
        isLit: train.isLit,
    };
};
