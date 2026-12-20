import { servePool } from '../../shared/WorkerPool';
import { type BakeJob, bakeJob } from './bakeJob';
import type { TextureSet } from './TexelCanvas';
import { TextureCache } from './TextureCache';

const cache = TextureCache.open();

/** Where the cache keeps a job's textures. */
const cacheKey = (job: BakeJob): string => (job.kind === 'material' ? `material:${job.key}@${job.detail}` : job.kind);

/** The job's textures as an earlier visit kept them, or else baked now and kept for the next. */
const recall = async (job: BakeJob): Promise<TextureSet | undefined> => {
    const shelf = await cache;
    const key = cacheKey(job);
    const kept = await shelf?.get(key);
    if (kept) return kept;

    const baked = await bakeJob(job);
    if (baked) shelf?.put(key, baked);
    return baked;
};

servePool(recall, (textures) =>
    [textures?.map, textures?.normalMap, textures?.roughnessMap].flatMap((image) => {
        const buffer = image?.pixels.buffer;
        return buffer instanceof ArrayBuffer ? [buffer] : [];
    }),
);
