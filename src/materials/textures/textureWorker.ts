import { servePool } from '../../shared/WorkerPool';
import { type BakeJob, bakeJob } from './bakeJob';
import { isPacked, type TextureImage } from './packedImage';
import { forgetPhotos } from './surfacePhotos';
import type { TextureSet } from './TexelCanvas';
import { TextureCache } from './TextureCache';

const cache = TextureCache.open();

/** Where the cache keeps a job's textures. */
const cacheKey = (job: BakeJob): string =>
    job.kind === 'material' ? `material:${job.key}@${job.detail}:${job.family}` : job.kind;

/** Milliseconds a worker with nothing to bake keeps its photographs: past the end of a room's bakes, not into the next. */
const photosKeptFor = 15_000;

let forgetting: ReturnType<typeof setTimeout> | undefined;

/** The job's textures as an earlier visit kept them, or else baked now and kept for the next. */
const recall = async (job: BakeJob): Promise<TextureSet<TextureImage> | undefined> => {
    const shelf = await cache;
    const key = cacheKey(job);
    const kept = await shelf?.get(key);
    if (kept) return kept;

    clearTimeout(forgetting);
    try {
        const baked = await bakeJob(job);
        if (baked) shelf?.put(key, baked);
        return baked;
    } finally {
        forgetting = setTimeout(forgetPhotos, photosKeptFor);
    }
};

servePool(recall, (textures) =>
    [textures?.map, textures?.normalMap, textures?.roughnessMap].flatMap((image) => {
        if (!image) return [];

        const images = isPacked(image) ? image.levels.map(({ data }) => data) : [image.pixels];
        return images.flatMap(({ buffer }) => (buffer instanceof ArrayBuffer ? [buffer] : []));
    }),
);
