import { floorMod } from '../shared/math';
import { hash, hashUnit } from '../shared/random';
import type { ChunkCoordinates } from '../types/world';
import { estateAxis, estateBlocksOf, streetTwin } from './hillEstate';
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
    const { x, z } = streetTwin(seed, chunk);
    const { along } = estateBlocksOf(seed);
    const [at, row] = estateAxis(seed) === 'x' ? [x, z] : [z, x];
    const past = floorMod(at, along);
    return { at, past, every: along, stretch: hash(seed, 'railway', row, Math.floor(at / along)) };
};

/** Where the middle of the track lies across a room, `along` metres into it. */
export const railwayMiddle = (seed: number, chunk: ChunkCoordinates, along: number): number => {
    const { past, every, stretch } = placeAlong(seed, chunk);
    const { chunkSize: size } = worldConfig;
    if (past === 0) return size / 2;

    const share = (past - 1 + along / size) / (every - 1);
    const most = (hashUnit(stretch, 'swing') * 2 - 1) * estateRailwayConfig.swings;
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
    return messenger - sag * 4 * share * (1 - share);
};

/** Whether a room of the railway lies next to a crossing, from which anyone can walk to it. */
export const isBesideCrossing = (seed: number, chunk: ChunkCoordinates): boolean => {
    const { past, every } = placeAlong(seed, chunk);
    return past === 1 || past === every - 1;
};
