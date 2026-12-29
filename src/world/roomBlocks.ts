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

/** The square of four rooms a room is a quarter of where the whole world is cut into them on one grid. */
export const squareOnGrid = ({ x, z }: ChunkCoordinates): RoomBlock =>
    blockFrom({ x: 2 * Math.floor(x / 2), z: 2 * Math.floor(z / 2) }, 2, 2);
