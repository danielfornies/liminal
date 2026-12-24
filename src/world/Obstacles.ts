import { worldConfig } from '../design/worldConfig';
import { colliderBounds } from '../shared/geometry';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, Collider } from '../types/world';
import { chunkAt, chunkKey } from './chunkKeys';
import { blocksBodyAt, pushOut } from './WorldPhysics';

const { chunkSize } = worldConfig;
/** Metres either way of a bucket of colliders, and how wide a body can be asked about, from its middle. */
const bucketSize = 2;
const widest = 0.4;

/**
 * What stands in the built chunks, sorted into buckets so that a search over a whole floor can ask of thousands of
 * places whether a body has room there. It holds things as they stood when a chunk was first asked about.
 */
export class Obstacles {
    private readonly buckets = new Map<string, Map<string, Collider[]>>();

    /** @param colliders What stands in a chunk; none where nothing is built, and no body goes. */
    constructor(private readonly colliders: (coordinates: ChunkCoordinates) => readonly Collider[] | undefined) {}

    /** Whether a body of `radius`, `height` tall with its feet at `feet`, has no room at `point`. */
    isBlocked(point: Vec2, feet: number, height: number, radius: number): boolean {
        const [x, z] = point;
        // A wall on the border between two chunks may belong to either.
        const chunks = new Map(
            [-radius, radius].flatMap((dx) =>
                [-radius, radius].map((dz) => {
                    const coordinates = chunkAt(x + dx, z + dz, chunkSize);
                    return [chunkKey(coordinates), coordinates] as const;
                }),
            ),
        );
        const bucket = `${Math.floor(x / bucketSize)},${Math.floor(z / bucketSize)}`;
        for (const [key, coordinates] of chunks) {
            const buckets = this.bucketsOf(key, coordinates);
            if (!buckets) return true;

            const near = buckets.get(bucket) ?? [];
            if (near.some((each) => blocksBodyAt(each, feet, height) && pushOut(point, radius, each) !== null))
                return true;
        }
        return false;
    }

    /** What stands in a chunk, by the buckets it reaches into, or none where nothing is built. */
    private bucketsOf(key: string, coordinates: ChunkCoordinates): Map<string, Collider[]> | undefined {
        const known = this.buckets.get(key);
        if (known) return known;

        const colliders = this.colliders(coordinates);
        if (!colliders) return undefined;

        const buckets = new Map<string, Collider[]>();
        for (const collider of colliders) {
            const { x0, z0, x1, z1 } = colliderBounds(collider);
            for (let i = Math.floor((x0 - widest) / bucketSize); i <= Math.floor((x1 + widest) / bucketSize); i++)
                for (let j = Math.floor((z0 - widest) / bucketSize); j <= Math.floor((z1 + widest) / bucketSize); j++) {
                    const bucket = buckets.get(`${i},${j}`);
                    if (bucket) bucket.push(collider);
                    else buckets.set(`${i},${j}`, [collider]);
                }
        }
        this.buckets.set(key, buckets);
        return buckets;
    }
}
