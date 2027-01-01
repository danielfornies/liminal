import { isMaterialKey, materialCatalog } from '../materialCatalog';
import type { MaterialSpec } from '../materialSpec';
import { grainImage } from './grainTexture';
import { type BlockFamily, packedSet, type TextureImage } from './packedImage';
import { loadPhoto, MissingPhoto } from './surfacePhotos';
import { type TextureSet, withTextureScale } from './TexelCanvas';
import { wearImage } from './wearTexture';

/**
 * What to bake: the texture set of a material, at `detail` times its recipe's own size, halved below 1, and packed in the
 * formats of `family` if the graphics card reads any; or the grain every surface shares or the wear some take, each as a set
 * of its `map` alone, never packed, since its four channels have nothing to do with each other.
 */
export type BakeJob =
    { kind: 'material'; key: string; detail: number; family?: BlockFamily } | { kind: 'grain' } | { kind: 'wear' };

/** The textures a job makes. */
export const bakeJob = async (job: BakeJob): Promise<TextureSet<TextureImage> | undefined> => {
    if (job.kind === 'grain') return { map: grainImage() };
    if (job.kind === 'wear') return { map: await wearImage() };
    if (!isMaterialKey(job.key)) throw new Error(`Unknown material ${job.key}`);

    const spec: MaterialSpec = materialCatalog[job.key];
    const textures = 'textures' in spec ? spec.textures : undefined;
    if (!textures) return undefined;

    // A generator asks for the photographs it lays as it runs; each one missing is loaded and the bake begun again.
    for (;;) {
        try {
            const painted = withTextureScale(job.detail, textures);
            return job.family ? packedSet(painted, job.family) : painted;
        } catch (error) {
            if (!(error instanceof MissingPhoto)) throw error;

            await loadPhoto(error.name);
        }
    }
};
