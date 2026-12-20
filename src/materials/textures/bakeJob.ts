import { isMaterialKey, materialCatalog } from '../materialCatalog';
import type { MaterialSpec } from '../materialSpec';
import { grainImage } from './grainTexture';
import type { TextureSet } from './TexelCanvas';

/** What to bake: the texture set of a material, or the grain every surface shares, as a set of its `map` alone. */
export type BakeJob = { kind: 'material'; key: string } | { kind: 'grain' };

/** The textures a job makes. */
export const bakeJob = (job: BakeJob): TextureSet | undefined => {
    if (job.kind === 'grain') return { map: grainImage() };
    if (!isMaterialKey(job.key)) throw new Error(`Unknown material ${job.key}`);

    const spec: MaterialSpec = materialCatalog[job.key];
    return 'textures' in spec ? spec.textures?.() : undefined;
};
