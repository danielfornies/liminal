import { floorMod, sagAt } from '../shared/math';
import { hash, hashUnit } from '../shared/random';
import { type ChunkCoordinates, oppositeSide } from '../types/world';
import { neighborOf } from '../world/chunkKeys';
import { estateBlocksOf, onStreetGrid } from './hillEstate';
import { homeRailway } from './homeRailway';
import { homeStreetsAt } from './journey';
import { worldConfig } from './worldConfig';

/**
 * The railway through the estate on the hill (`hillEstate.ts`): one track on a bed of broken stone, under a wire. It lies straight
 * at every crossing and bends aside and back between them, in the same line whichever room of it is asked. Lengths are in metres.
 */
export const estateRailwayConfig = {
    /** The furthest it bends aside between two crossings. */
    swings: 2.3,
    /** Its bed: half how wide it is at its top and at its foot, and how high it stands. */
    bed: { top: 1.55, foot: 2.5, high: 0.2 },
    /** How far from its middle the masts stand, one in every other room, and the heights over the ground of the wires they carry. */
    masts: { aside: 3, every: 2, contact: 5, messenger: 6.25, sag: 0.8, feeder: 6.9 },
} as const;

/** Where a chunk lies along the railway: how many rooms past a crossing, what the stretch from there to the next is known by, and which. */
const placeAlong = (seed: number, chunk: ChunkCoordinates) => {
    const { along } = estateBlocksOf(seed);
    const { along: at, across: row } = onStreetGrid(seed, chunk);
    const past = floorMod(at, along);
    return { at, past, every: along, stretch: hash(seed, 'railway', row, Math.floor(at / along)) };
};

/** Whether the track of a stretch of the streets of home lies straight, as it does on the way into the ground, and back. */
const liesStraight = (seed: number, chunk: ChunkCoordinates): boolean => {
    const tunnel = homeRailway(seed)?.tunnel;
    if (!tunnel || !homeStreetsAt(seed, chunk)) return false;

    const every = estateBlocksOf(seed).along;
    const stretchOf = (each: ChunkCoordinates) => Math.floor(onStreetGrid(seed, each).along / every);
    const { first, onward } = tunnel;
    return stretchOf(chunk) === stretchOf(neighborOf(first, oppositeSide[onward]));
};

/** Where the middle of the track lies across a room, `along` metres into it. */
export const railwayMiddle = (seed: number, chunk: ChunkCoordinates, along: number): number => {
    const { past, every, stretch } = placeAlong(seed, chunk);
    const { chunkSize: size } = worldConfig;
    if (past === 0) return size / 2;

    const share = (past - 1 + along / size) / (every - 1);
    const most = liesStraight(seed, chunk) ? 0 : (hashUnit(stretch, 'swing') * 2 - 1) * estateRailwayConfig.swings;
    return size / 2 + most * Math.sin(Math.PI * share) ** 2;
};

/** The side of the track the reeds and the masts of a stretch stand on, across it. */
export const overgrownSide = (seed: number, chunk: ChunkCoordinates): 1 | -1 =>
    placeAlong(seed, chunk).stretch % 2 ? 1 : -1;

/** Whether a mast stands in a room of the railway, at the middle of it. */
export const holdsMast = (seed: number, chunk: ChunkCoordinates): boolean =>
    floorMod(placeAlong(seed, chunk).at, estateRailwayConfig.masts.every) === 1;

/** How high the wire that carries the other hangs `along` metres into a room: lowest halfway from one mast to the next. */
export const messengerHeight = (seed: number, chunk: ChunkCoordinates, along: number): number => {
    const { every, messenger, sag } = estateRailwayConfig.masts;
    const { chunkSize: size } = worldConfig;
    const apart = every * size;
    const share = floorMod(placeAlong(seed, chunk).at * size + along - size * 1.5, apart) / apart;
    return messenger - sagAt(sag, share);
};

/** Whether a room of the railway lies next to a crossing, from which anyone can walk to it. */
export const isBesideCrossing = (seed: number, chunk: ChunkCoordinates): boolean => {
    const { past, every } = placeAlong(seed, chunk);
    return past === 1 || past === every - 1;
};
