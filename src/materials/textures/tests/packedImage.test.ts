import { meanColor } from '../meanColor';
import { type BlockFamily, isPacked, type PackedImage, packedSet } from '../packedImage';
import { channelsOf, type PixelImage, type TextureSet } from '../TexelCanvas';
import { readBc5, readBc7 } from './blockDecoders';

const side = 64;
type Paint = (x: number, y: number) => number[];

const imageOf = (paint: Paint, isColor: boolean): PixelImage => ({
    columns: side,
    rows: side,
    isColor,
    pixels: Uint8Array.from(
        Array.from({ length: side * side }, (_, i) => paint(i % side, Math.floor(i / side))).flat(),
    ),
});

/** A surface as the game has them: bricks in two colours with pale joints, the slopes of their edges, and a worn gloss. */
const painted = (): TextureSet => ({
    map: imageOf(
        (x, y) => (x % 32 < 2 || y % 16 < 2 ? [170, 165, 150, 255] : [120 + (x % 7), 60 + (y % 5), 50, 255]),
        true,
    ),
    normalMap: imageOf(
        (x, y) => [128 + Math.round(60 * Math.sin(x)), 128 + Math.round(60 * Math.cos(y / 2)), 200, 255],
        false,
    ),
    roughnessMap: imageOf((x, y) => [0, 140 + ((x + y) % 40)], false),
});

const packedMap = (family: BlockFamily, map: PixelImage): PackedImage => {
    const packed = packedSet({ map }, family).map;
    if (!isPacked(packed)) throw new Error('The image was not packed');

    return packed;
};

/** How far off the first `channels` of a packed image are from what was painted, as the root of the mean square. */
const errorOf = (
    image: PixelImage,
    packed: PackedImage,
    read: (block: Uint8Array) => number[][],
    channels: number,
): number => {
    const [{ data }] = packed.levels;
    let sum = 0;
    for (let block = 0; block < data.length / 16; block++)
        for (const [texel, values] of read(data.subarray(block * 16, block * 16 + 16)).entries()) {
            const x = (block % (side / 4)) * 4 + (texel % 4);
            const y = Math.floor(block / (side / 4)) * 4 + Math.floor(texel / 4);
            for (let c = 0; c < channels; c++)
                sum += (values[c] - image.pixels[(y * side + x) * channelsOf(image) + c]) ** 2;
        }
    return Math.sqrt(sum / (side * side * channels));
};

describe('an image packed for the graphics card', () => {
    test('looks as it was painted, in the formats of a computer', () => {
        const [was, packed] = [painted(), packedSet(painted(), 'bc')];
        const pairs = [
            [was.map, packed.map, readBc7, 4],
            [was.normalMap, packed.normalMap, readBc5, 2],
            [was.roughnessMap, packed.roughnessMap, readBc5, 2],
        ] as const;
        for (const [image, packedImage, read, channels] of pairs) {
            if (!image || !packedImage || !isPacked(packedImage)) throw new Error('An image was not packed');

            expect(errorOf(image, packedImage, read, channels)).toBeLessThan(4);
        }
    });

    test('takes a byte a texel, with every smaller size down to one texel', () => {
        for (const family of ['bc', 'astc'] as const) {
            const { levels } = packedMap(family, painted().map);
            expect(levels.map(({ width }) => width)).toEqual([64, 32, 16, 8, 4, 2, 1]);
            expect(levels[0].data).toHaveLength(side * side);
            expect(levels.slice(-3).map(({ data }) => data.length)).toEqual([16, 16, 16]);
        }
    });

    test('keeps what is opaque opaque, and holes as holes', () => {
        const map = imageOf((x) => [40, 90, 30, x % 8 < 4 ? 255 : 0], true);
        const { data } = packedMap('bc', map).levels[0];
        expect(readBc7(data.subarray(0, 16)).every(([, , , alpha]) => alpha === 255)).toBe(true);
        expect(readBc7(data.subarray(16, 32)).every(([, , , alpha]) => alpha <= 1)).toBe(true);
    });

    test('tells its mean colour as the painted one did', () => {
        const { map } = painted();
        const before = meanColor(map);
        const after = meanColor(packedMap('astc', map));
        for (const channel of ['r', 'g', 'b'] as const) expect(after[channel]).toBeCloseTo(before[channel], 2);
    });

    test('lets go of what was painted, which its recipe would keep', () => {
        const set = painted();
        packedSet(set, 'bc');
        expect(set.map.pixels).toHaveLength(0);
    });

    test('is left as it is where its sides are no whole number of blocks', () => {
        const map: PixelImage = { columns: 6, rows: 4, pixels: new Uint8Array(96), isColor: true };
        expect(packedSet({ map }, 'bc').map).toBe(map);
    });
});

/** Packed blocks that an outside reader of the format (texture2ddecoder 1.0) reads back as they were painted. */
describe('a block as a phone reads it', () => {
    const blockOf = (use: keyof TextureSet, paint: Paint): string => {
        const image: PixelImage = { ...imageOf(paint, use === 'map'), columns: 4, rows: 4 };
        image.pixels = image.pixels.slice(0, 16 * channelsOf({ ...image, columns: side, rows: side }));
        const blank: PixelImage = { columns: 4, rows: 4, pixels: new Uint8Array(64), isColor: true };
        const packed = packedSet({ map: blank, [use]: image }, 'astc')[use];
        if (!packed || !isPacked(packed)) throw new Error('The image was not packed');

        return [...packed.levels[0].data].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    };

    test.each([
        ['opaque colour', 'map', (x) => [10 + x, 200 - x * 2, 90, 255], '510233145491b5b4002460b7f2bbb3b8'],
        [
            'colour with holes',
            'map',
            (x) => [10 + x, 200 - x * 2, 90, x % 3 ? 255 : 0],
            '438025247273b5b400fe012424141412',
        ],
        ['two slopes', 'normalMap', (x) => [100 + x * 3, 150 - x * 4, 255, 255], '5284c822b52c9960d7ce53a9b4766ea0'],
        ['roughness', 'roughnessMap', (x) => [0, 60 + x * 5], '5302780e0100ffeed94a0ade6ac10802'],
    ] as [string, keyof TextureSet, Paint, string][])('%s', (_, use, paint, hex) => {
        expect(blockOf(use, paint)).toBe(hex);
    });
});
