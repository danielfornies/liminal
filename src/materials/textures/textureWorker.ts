import { type BakeJob, bakeJob } from './bakeJob';
import type { TextureSet } from './TexelCanvas';

/** A request to bake a job, and the answer. */
export type BakeRequest = { id: number; job: BakeJob };
export type BakeResponse = { id: number; textures?: TextureSet; error?: string };

const transferablesOf = (textures: TextureSet): ArrayBuffer[] =>
    [textures.map, textures.normalMap, textures.roughnessMap].flatMap((image) => {
        const buffer = image?.pixels.buffer;
        return buffer instanceof ArrayBuffer ? [buffer] : [];
    });

self.onmessage = (event: MessageEvent<BakeRequest>) => {
    const { id, job } = event.data;
    try {
        const textures = bakeJob(job);
        const response: BakeResponse = { id, textures };
        self.postMessage(response, { transfer: textures ? transferablesOf(textures) : [] });
    } catch (error) {
        const response: BakeResponse = { id, error: String(error) };
        self.postMessage(response);
    }
};
