import { CompressedTexture } from 'three';
import { shelve, toGpuTextures, unshelve } from '../gpuTextures';
import { packedSet } from '../packedImage';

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
        expect(map.image).toMatchObject({ data: image().pixels });
        map.onUpdate?.(map);
        expect(map.image).toMatchObject({ data: null, width: 2, height: 1 });

        shelve(textures);
        expect(map.image).toMatchObject({ data: new Uint8Array([10, 20, 30, 255]) });
        map.onUpdate?.(map);

        unshelve(textures, { map: image() });
        expect(map.image).toMatchObject({ data: image().pixels, width: 2, height: 1 });
    });

    it('keeps the form it was packed in, put away as one block of its mean', () => {
        const painted = () => {
            const pixels = Uint8Array.from({ length: 8 * 4 * 4 }, (_, index) => (index % 4 === 3 ? 255 : 90));
            return packedSet({ map: { columns: 8, rows: 4, pixels, isColor: true } }, 'bc');
        };
        const textures = toGpuTextures(painted(), 1);
        const { map } = textures;
        if (!(map instanceof CompressedTexture)) throw new Error('The texture is not packed');

        const sizes = () => map.mipmaps?.map(({ width, height }) => [width, height]);
        const whole = [
            [8, 4],
            [4, 2],
            [2, 1],
            [1, 1],
        ];
        expect(sizes()).toEqual(whole);
        map.onUpdate?.(map);
        expect(map.mipmaps?.map(({ data }) => data.length)).toEqual([0, 0, 0, 0]);

        shelve(textures);
        expect(map.image).toMatchObject({ width: 4, height: 4 });
        expect(sizes()).toEqual([[4, 4]]);

        unshelve(textures, painted());
        expect(map.image).toMatchObject({ width: 8, height: 4 });
        expect(sizes()).toEqual(whole);
    });
});
