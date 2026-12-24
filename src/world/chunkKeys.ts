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
