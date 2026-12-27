import { recipe } from '../materialSpec';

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
});
