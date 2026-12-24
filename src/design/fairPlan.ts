import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';

/**
 * The halls standing in the fairs. A fair district is cut into precincts, most of which hold one hall two rooms
 * wide, long or square, with a row and a column of open fair always left between it and the next. So a walk goes
 * off the midway under a roof and out again on the far side, several times over one fair.
 */
export const fairPlanConfig = {
    /** The halls each fair may hold, and their odds. */
    halls: {
        ghostPark: { winterGarden: 1 },
        fair: { winterGarden: 1.3, fairHall: 1 },
        nightFair: { fairHall: 1 },
    } as Partial<Record<ZoneId, Partial<Record<ZoneId, number>>>>,
    /** Chunks along a precinct, and the share of precincts that hold a hall. */
    precinct: 3,
    share: 0.65,
    /** The odds of each shape of hall. */
    shapes: { square: 1, wide: 2, deep: 2 },
} as const;

/** The hall block a chunk lies in: the first chunk of it, or undefined where the precinct leaves the chunk open. */
export const hallBlockAt = (seed: number, { x, z }: ChunkCoordinates): ChunkCoordinates | undefined => {
    const { precinct, share, shapes } = fairPlanConfig;
    const row = Math.floor(z / precinct);
    // Each row of precincts is slid along by its own amount, so the halls never line up in a grid.
    const shift = hash(seed, 'fairRow', row) % precinct;
    const column = Math.floor((x + shift) / precinct);
    if (hashUnit(seed, 'fairHall', column, row) >= share) return undefined;

    const random = new SeededRandom(hash(seed, 'fairShape', column, row));
    const shape = random.weighted(shapes);
    const narrow = random.integer(0, 1);
    const [localX, localZ] = [x + shift - column * precinct, z - row * precinct];
    const across = shape === 'deep' ? localX === narrow : localX < 2;
    const along = shape === 'wide' ? localZ === narrow : localZ < 2;
    return across && along ? { x: column * precinct - shift, z: row * precinct } : undefined;
};

/** Which hall stands over the block beginning at `block`, in a fair of `zone`, or undefined in any other zone. */
export const hallOf = (seed: number, block: ChunkCoordinates, zone: ZoneId): ZoneId | undefined => {
    const odds = fairPlanConfig.halls[zone];
    return odds && new SeededRandom(hash(seed, 'fairKind', block.x, block.z)).weighted(odds);
};
