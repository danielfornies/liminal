import { shelve, texturesOf, toGpuTextures, unshelve } from '../textures/gpuTextures';
import { type PixelImage, type TextureSet } from '../textures/TexelCanvas';

const image = (side: number, texel: number[]): PixelImage => ({
    columns: side,
    rows: side,
    pixels: new Uint8Array(Array.from({ length: side * side }, () => texel).flat()),
    isColor: true,
});
const set: TextureSet = { map: image(64, [200, 100, 50, 255]), roughnessMap: image(32, [10, 20, 30, 255]) };

describe('textures put away', () => {
    test('are their mean colour, one texel large, in the textures their materials hold', () => {
        const textures = toGpuTextures(set, 1);
        const [map] = texturesOf(textures);
        let letGo = 0;
        map.addEventListener('dispose', () => letGo++);
        const { version } = map;
        shelve(textures);
        expect(texturesOf(textures)[0]).toBe(map);
        expect(map.image).toMatchObject({ width: 1, height: 1 });
        expect(map.image).toMatchObject({ data: new Uint8Array([200, 100, 50, 255]) });
        expect(letGo).toBe(1);
        expect(map.version).toBeGreaterThan(version);
    });

    test('come back as they were', () => {
        const textures = toGpuTextures(set, 1);
        shelve(textures);
        unshelve(textures, set);
        expect(textures.map.image).toMatchObject({ width: 64, height: 64, data: set.map.pixels });
        expect(textures.roughnessMap?.image).toMatchObject({ width: 32, height: 32 });
        expect(textures.normalMap).toBeUndefined();
    });
});
