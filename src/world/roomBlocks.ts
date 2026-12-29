import type { ChunkCoordinates } from '../types/world';
import { edgeKey, neighborOf } from './chunkKeys';

/** Rooms that make one hall: the north-west one first, and the edges `within` it, between one of them and the next. */
export type RoomBlock = { rooms: readonly ChunkCoordinates[]; within: readonly string[] };

/** The block `wide` rooms from west to east and `deep` from north to south, of which `first` is the north-west one. */
const blockFrom = (first: ChunkCoordinates, wide: number, deep: number): RoomBlock => {
    const rooms = Array.from({ length: wide * deep }, (_, index) => ({
        x: first.x + (index % wide),
        z: first.z + Math.floor(index / wide),
    }));
    return {
        rooms,
        within: rooms.flatMap((room) => [
            ...(room.x < first.x + wide - 1 ? [edgeKey(room, 'e')] : []),
            ...(room.z < first.z + deep - 1 ? [edgeKey(room, 's')] : []),
        ]),
    };
};

/** The four squares of four rooms that a room could be a quarter of. */
export const squaresRound = ({ x, z }: ChunkCoordinates): RoomBlock[] =>
    [0, 1].flatMap((west) => [0, 1].map((north) => blockFrom({ x: x - west, z: z - north }, 2, 2)));

/** The four pairs of rooms that a room could be half of. */
export const pairsRound = (room: ChunkCoordinates): RoomBlock[] => [
    blockFrom(room, 2, 1),
    blockFrom(neighborOf(room, 'w'), 2, 1),
    blockFrom(room, 1, 2),
    blockFrom(neighborOf(room, 'n'), 1, 2),
];

/** The blocks of `across` rooms each way that a room could be part of, those it stands nearest the middle of first. */
export const blocksRound = (room: ChunkCoordinates, across: number): RoomBlock[] => {
    const half = (across - 1) / 2;
    const fromMiddle = ({ rooms: [first] }: RoomBlock) =>
        Math.abs(first.x + half - room.x) + Math.abs(first.z + half - room.z);
    return Array.from({ length: across * across }, (_, index) =>
        blockFrom({ x: room.x - (index % across), z: room.z - Math.floor(index / across) }, across, across),
    ).sort((a, b) => fromMiddle(a) - fromMiddle(b));
};

/** The block of `across` rooms each way a room is part of where the whole world is cut into them on one grid. */
export const blockOnGrid = ({ x, z }: ChunkCoordinates, across: number): RoomBlock =>
    blockFrom({ x: across * Math.floor(x / across), z: across * Math.floor(z / across) }, across, across);
