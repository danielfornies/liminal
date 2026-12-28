import { recipe } from '../materialSpec';
import { withTextureScale } from '../textures/TexelCanvas';

describe('a texture recipe', () => {
    test('runs once, and again only once the pixels it made were given to another thread', () => {
        const create = vi.fn(() => ({ map: { pixels: new Uint8Array(4), columns: 1, rows: 1, isColor: true } }));
        const bake = recipe(create);
        const { map } = bake();
        expect(bake().map).toBe(map);
        structuredClone(map.pixels, { transfer: [map.pixels.buffer as ArrayBuffer] });
        expect(bake().map.pixels).toHaveLength(4);
        expect(create).toHaveBeenCalledTimes(2);
    });

    test('is halved again for each halving of the detail', () => {
        const create = () => ({ map: { pixels: new Uint8Array(64), columns: 4, rows: 4, isColor: true } });
        expect(withTextureScale(0.25, recipe(create)).map).toMatchObject({ columns: 1, rows: 1 });
    });

    test('keeps no whole image behind the half it hands over at a detail below 1', () => {
        const create = vi.fn(() => ({ map: { pixels: new Uint8Array(16), columns: 2, rows: 2, isColor: true } }));
        const textures = recipe(create);
        const { map } = withTextureScale(0.5, textures);
        expect(map).toMatchObject({ columns: 1, rows: 1 });
        expect(withTextureScale(0.5, textures).map).toBe(map);
    });
});
