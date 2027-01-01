import { graceSeconds, spareCores, type Tenure, WorkerPool } from '../../shared/WorkerPool';
import { type MaterialKey, materialCatalog } from '../materialCatalog';
import type { MaterialSpec } from '../materialSpec';
import { type BakeJob, bakeJob } from './bakeJob';
import type { BlockFamily, TextureImage } from './packedImage';
import type { TextureSet } from './TexelCanvas';

const recipeOf = (key: MaterialKey) => {
    const spec: MaterialSpec = materialCatalog[key];
    return 'textures' in spec ? spec.textures : undefined;
};

/** The most workers that bake at once, where there are cores to spare, and how long each stays. */
export type BakeWorkers = { textures: number; tenure?: { textures: Tenure } };

/**
 * Generates procedural textures on a pool of workers, so the page stays responsive and cores work in
 * parallel. Without workers (tests, old browsers) it generates them in place.
 */
export class TextureBaker {
    private readonly pool: WorkerPool<BakeJob, TextureSet<TextureImage> | undefined>;

    /**
     * @param detail How many times finer than its recipe's own size each material is baked (`textureDetail`).
     * @param family The formats to pack them in, where the graphics card reads any.
     */
    constructor(
        private readonly detail: number,
        { textures, tenure }: BakeWorkers,
        private readonly family?: BlockFamily,
    ) {
        this.pool = new WorkerPool(
            () => new Worker(new URL('./textureWorker.ts', import.meta.url), { type: 'module' }),
            spareCores(textures),
            tenure?.textures,
            graceSeconds,
        );
    }

    /** The texture recipe a material uses, to share results between materials naming the same one. */
    static recipeOf(key: MaterialKey): unknown {
        return recipeOf(key);
    }

    /** Bakes a material's textures, after all others while nobody waits on them by `isAwaited`. */
    bake(key: MaterialKey, isAwaited: () => boolean): Promise<TextureSet<TextureImage> | undefined> {
        return this.run({ kind: 'material', key, detail: this.detail, family: this.family }, isAwaited);
    }

    /** The grain every lit surface shares (see `grainTexture.ts`). */
    async bakeGrain(): Promise<TextureImage> {
        const set = await this.run({ kind: 'grain' });
        if (!set) throw new Error('The grain baked no image');

        return set.map;
    }

    /** The scuffs and scratches of use that worn surfaces take (see `wearTexture.ts`). */
    async bakeWear(): Promise<TextureImage> {
        const set = await this.run({ kind: 'wear' });
        if (!set) throw new Error('The wear baked no image');

        return set.map;
    }

    /** Stops the workers, for a world left behind. */
    dispose(): void {
        this.pool.terminate();
    }

    private run(job: BakeJob, isAwaited?: () => boolean): Promise<TextureSet<TextureImage> | undefined> {
        if (!this.pool.size) return bakeJob(job);

        return this.pool.run(job, [], isAwaited);
    }
}
