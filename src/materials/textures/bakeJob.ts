import { isMaterialKey, materialCatalog } from '../materialCatalog';
import type { MaterialSpec } from '../materialSpec';
import { grainImage } from './grainTexture';
import { loadPhoto, MissingPhoto } from './surfacePhotos';
import { halvedSet, type TextureSet, withTextureScale } from './TexelCanvas';
import { wearImage } from './wearTexture';

/**
 * What to bake: the texture set of a material, at `detail` times its recipe's own size, halved below 1, or the grain every
 * surface shares or the wear some take, each as a set of its `map` alone.
 */
export type BakeJob = { kind: 'material'; key: string; detail: number } | { kind: 'grain' } | { kind: 'wear' };

/** The textures a job makes. */
export const bakeJob = async (job: BakeJob): Promise<TextureSet | undefined> => {
    if (job.kind === 'grain') return { map: grainImage() };
    if (job.kind === 'wear') return { map: await wearImage() };
    if (!isMaterialKey(job.key)) throw new Error(`Unknown material ${job.key}`);

    const spec: MaterialSpec = materialCatalog[job.key];
    const textures = 'textures' in spec ? spec.textures : undefined;
    if (!textures) return undefined;

    // A generator asks for the photographs it lays as it runs; each one missing is loaded and the bake begun again.
    for (;;) {
        try {
            const set = withTextureScale(job.detail, textures);
            return job.detail < 1 ? halvedSet(set) : set;
        } catch (error) {
            if (!(error instanceof MissingPhoto)) throw error;

            await loadPhoto(error.name);
        }
    }
};
