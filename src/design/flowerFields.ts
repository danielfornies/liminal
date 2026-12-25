import type { ChunkContext } from '../construction/ChunkContext';
import type { MaterialKey } from '../materials/materialCatalog';
import { typedEntries } from '../shared/objects';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { voronoiCell } from '../world/zoneMap';

/** The flowers the hills are sown with, a tuft of each, and how often a field is of it. */
const flowerOdds = {
    poppyTuft: 1,
    cornflowerTuft: 1.2,
    daisyTuft: 1.2,
    lavenderTuft: 1.2,
    buttercupTuft: 1,
} as const satisfies Partial<Record<MaterialKey, number>>;

export type FlowerTuft = keyof typeof flowerOdds;

export const flowerTufts = typedEntries(flowerOdds).map(([flower]) => flower);

/** How wide a field of one flower is, how far its edge strays, and over how many metres it strays. */
const fieldConfig = { meters: 46, stray: 11, wander: 17 } as const;

/**
 * The one flower that grows round `point`. The hills are sown in fields of a single colour laid out over the whole world,
 * which meet along ragged lines and run on from chunk to chunk.
 */
export const flowerAt = (context: ChunkContext, point: Vec2): FlowerTuft => {
    const { origin, info } = context;
    const { meters, stray, wander } = fieldConfig;
    const [x, z] = [origin[0] + point[0], origin[1] + point[1]];
    const strayed = (salt: string) => stray * valueNoise(x / wander, z / wander, hash(info.worldSeed, salt));
    const seed = hash(info.worldSeed, 'flower fields');
    const { cell } = voronoiCell(x + strayed('fields east'), z + strayed('fields south'), meters, seed);
    return new SeededRandom(hash(seed, cell.x, cell.z)).weighted(flowerOdds);
};
