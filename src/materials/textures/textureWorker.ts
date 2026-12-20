import { servePool } from '../../shared/WorkerPool';
import { bakeJob } from './bakeJob';

servePool(bakeJob, (textures) =>
    [textures?.map, textures?.normalMap, textures?.roughnessMap].flatMap((image) => {
        const buffer = image?.pixels.buffer;
        return buffer instanceof ArrayBuffer ? [buffer] : [];
    }),
);
