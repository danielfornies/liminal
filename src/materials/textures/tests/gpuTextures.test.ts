import { shelve, toGpuTextures, unshelve } from '../gpuTextures';

const image = () => ({
    columns: 2,
    rows: 1,
    isColor: true,
    pixels: new Uint8Array([10, 20, 30, 255, 10, 20, 30, 255]),
});

describe('a texture on the graphics card', () => {
    it('leaves no image on the page once drawn, and is still put away as its mean and brought back whole', () => {
        const textures = toGpuTextures({ map: image() }, 1);
        const { map } = textures;
        expect(map.image.data).toHaveLength(8);
        map.onUpdate?.(map);
        expect(map.image.data).toBeNull();
        expect(map.image).toMatchObject({ width: 2, height: 1 });

        shelve(textures);
        expect([...(map.image.data ?? [])]).toEqual([10, 20, 30, 255]);
        map.onUpdate?.(map);

        unshelve(textures, { map: image() });
        expect(map.image.data).toHaveLength(8);
        expect(map.image).toMatchObject({ width: 2, height: 1 });
    });
});
