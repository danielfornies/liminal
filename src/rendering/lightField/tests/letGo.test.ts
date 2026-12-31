import type { WebGPURenderer } from 'three/webgpu';
import { createSharedUniforms } from '../../../materials/sharedUniforms';
import { holds } from '../../../shared/tests/holds';
import type { LoadedChunk } from '../../../world/ChunkStreamer';
import { chunkKey } from '../../../world/chunkKeys';
import { LightField } from '../LightField';

describe('the light of rooms left behind', () => {
    test('keeps nothing they were built of', () => {
        const chunkAt = (x: number) => ({ coordinates: { x, z: 0 }, elevation: 0 }) as LoadedChunk;
        const [left, ahead] = [chunkAt(0), chunkAt(1)];
        const loaded = new Map([left, ahead].map((chunk) => [chunkKey(chunk.coordinates), chunk]));
        const renderer = { backend: {}, initTexture: () => undefined, copyTextureToTexture: () => undefined };
        const field = new LightField(renderer as unknown as WebGPURenderer, createSharedUniforms(), 1, {
            chunks: () => loaded.values(),
            chunk: (coordinates) => loaded.get(chunkKey(coordinates)),
            isOutdoor: () => false,
            plan: {} as never,
            albedo: () => undefined,
            onStroke: () => undefined,
        });
        field.update([8, 8], 0, 0);
        const kept = new Set([left, ahead].filter((chunk) => holds({ ...field, world: undefined }, chunk)));
        expect(kept.size).toBe(2);

        loaded.delete(chunkKey(left.coordinates));
        field.update([24, 8], 1, 0);
        expect(holds({ ...field, world: undefined }, left)).toBe(false);
        expect(holds({ ...field, world: undefined }, ahead)).toBe(true);
    });
});
