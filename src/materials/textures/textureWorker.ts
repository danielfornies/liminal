import { isMaterialKey, materialCatalog } from '../materialCatalog';
import type { MaterialSpec } from '../materialSpec';
import type { TextureSet } from './TexelCanvas';

/** A request to generate the texture set of a material, and the answer. */
export type BakeRequest = { id: number; key: string };
export type BakeResponse = { id: number; textures?: TextureSet; error?: string };

const transferablesOf = (textures: TextureSet): ArrayBuffer[] =>
    [textures.map, textures.normalMap, textures.roughnessMap].flatMap((image) => {
        const buffer = image?.pixels.buffer;
        return buffer instanceof ArrayBuffer ? [buffer] : [];
    });

self.onmessage = (event: MessageEvent<BakeRequest>) => {
    const { id, key } = event.data;
    try {
        if (!isMaterialKey(key)) throw new Error(`Unknown material ${key}`);

        const spec: MaterialSpec = materialCatalog[key];
        const textures = 'textures' in spec ? spec.textures?.() : undefined;
        const response: BakeResponse = { id, textures };
        self.postMessage(response, { transfer: textures ? transferablesOf(textures) : [] });
    } catch (error) {
        const response: BakeResponse = { id, error: String(error) };
        self.postMessage(response);
    }
};
