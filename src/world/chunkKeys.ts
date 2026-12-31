import { worldConfig } from '../design/worldConfig';
import type { Vec2 } from '../types/geometry';
import { type ChunkCoordinates, type Side, sides } from '../types/world';

/** `"x,z"`, the key chunks are saved and looked up by. */
export const chunkKey = ({ x, z }: ChunkCoordinates) => `${x},${z}`;

/** The chunk a key names: the inverse of {@link chunkKey}. */
export const chunkOfKey = (key: string): ChunkCoordinates => {
    const [x, z] = key.split(',').map(Number);
    return { x, z };
};

export const neighborOf = ({ x, z }: ChunkCoordinates, side: Side): ChunkCoordinates => {
    switch (side) {
        case 'n':
            return { x, z: z - 1 };
        case 's':
            return { x, z: z + 1 };
        case 'w':
            return { x: x - 1, z };
        case 'e':
            return { x: x + 1, z };
    }
};

/** The side of `chunk` its neighbour `to` lies on. */
export const sideToward = (chunk: ChunkCoordinates, to: ChunkCoordinates): Side =>
    sides.find((side) => chunkKey(neighborOf(chunk, side)) === chunkKey(to)) ?? 'n';

/** The side of a chunk that lies most nearly along `way`. */
export const sideFacing = ([x, z]: Vec2): Side => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'e' : 'w') : z > 0 ? 's' : 'n');

/**
 * The key of the edge on `side` of a chunk, shared by the chunk beyond it.
 * `h:x:z` is the edge along x at the chunk border z; `v:x:z` the edge along z at border x.
 */
export const edgeKey = ({ x, z }: ChunkCoordinates, side: Side): string => {
    switch (side) {
        case 'n':
            return `h:${x}:${z}`;
        case 's':
            return `h:${x}:${z + 1}`;
        case 'w':
            return `v:${x}:${z}`;
        case 'e':
            return `v:${x + 1}:${z}`;
    }
};

/** How far apart two chunks lie, in chunks. */
export const chunksBetween = (a: ChunkCoordinates, b: ChunkCoordinates): number => Math.hypot(a.x - b.x, a.z - b.z);

/** How many metres a point on the floor plane lies from the nearest side of a chunk; 0 within it. */
export const metersToChunk = ([x, z]: Vec2, coordinates: ChunkCoordinates): number => {
    const size = worldConfig.chunkSize;
    const [left, top] = [coordinates.x * size, coordinates.z * size];
    return Math.hypot(Math.max(left - x, 0, x - left - size), Math.max(top - z, 0, z - top - size));
};

/** The two chunks an edge separates. */
export const chunksOfEdge = (key: string): [ChunkCoordinates, ChunkCoordinates] => {
    const [orientation, x, z] = key.split(':');
    const [cx, cz] = [Number(x), Number(z)];
    return orientation === 'h'
        ? [
              { x: cx, z: cz - 1 },
              { x: cx, z: cz },
          ]
        : [
              { x: cx - 1, z: cz },
              { x: cx, z: cz },
          ];
};

/** The chunk holding a world position, in metres. */
export const chunkAt = (x: number, z: number, chunkSize: number): ChunkCoordinates => ({
    x: Math.floor(x / chunkSize),
    z: Math.floor(z / chunkSize),
});

/** Offsets of the chunks no further than `radius` chunks off as the crow flies, nearest first. */
export const offsetsAround = (radius: number): readonly Vec2[] => {
    const span = Array.from({ length: radius * 2 + 1 }, (_, index) => index - radius);
    return span
        .flatMap((dx) => span.map((dz): Vec2 => [dx, dz]))
        .filter((offset) => Math.hypot(...offset) <= radius + 0.5)
        .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
};

/** Offsets of the chunks from `least` to `most` rooms' walk away, nearest first. */
export const offsetsWithin = (least: number, most: number): readonly Vec2[] => {
    const span = Array.from({ length: 2 * most + 1 }, (_, index) => index - most);
    const rooms = ([dx, dz]: Vec2) => Math.abs(dx) + Math.abs(dz);
    return span
        .flatMap((dx) => span.map((dz): Vec2 => [dx, dz]))
        .filter((offset) => rooms(offset) >= least && rooms(offset) <= most)
        .sort((a, b) => rooms(a) - rooms(b));
};
