import { writeAstcColor, writeAstcGreen, writeAstcPair } from './astcBlocks';
import { writeBc5, writeBc7 } from './bcBlocks';
import { BlockBits, blockBytes } from './blockBits';
import { blockSide, blockTexels } from './blockLine';
import { channelsOf, halved, type PixelImage, type TextureSet } from './TexelCanvas';

/** The images of a texture set, by what each tells. */
type ImageUse = keyof TextureSet;

/**
 * How a block of each image is written, in each family of formats: `bc` is what the graphics cards of computers read, and
 * `astc` what phones do. Either takes a byte a texel.
 */
const blockWriters = {
    bc: { map: writeBc7, normalMap: writeBc5, roughnessMap: writeBc5 },
    astc: { map: writeAstcColor, normalMap: writeAstcPair, roughnessMap: writeAstcGreen },
} as const satisfies Record<string, Record<ImageUse, (texels: Float32Array, bits: BlockBits) => void>>;

export type BlockFamily = keyof typeof blockWriters;

/** One size of a packed image, its blocks row by row. */
export type PackedLevel = { width: number; height: number; data: Uint8Array };

/**
 * An image as a graphics card keeps it packed, in blocks of four texels by four, with all its smaller copies for far off,
 * the last of them a single texel. `mean` is that texel: the image's mean colour.
 */
export type PackedImage = { family: BlockFamily; isColor: boolean; levels: PackedLevel[]; mean: PixelImage };

/** An image on its way to the graphics card: packed, or as it was painted where the card reads no packed ones. */
export type TextureImage = PixelImage | PackedImage;

export const isPacked = (image: TextureImage): image is PackedImage => 'levels' in image;

const texels = new Float32Array(blockTexels * 4).fill(255);

/** Reads the block at `left` and `top` into `texels`, its edge repeated where the image ends within it. */
const readBlock = ({ columns, rows, pixels }: PixelImage, channels: number, left: number, top: number): void => {
    for (let y = 0; y < blockSide; y++)
        for (let x = 0; x < blockSide; x++) {
            const from = (Math.min(top + y, rows - 1) * columns + Math.min(left + x, columns - 1)) * channels;
            for (let c = 0; c < channels; c++) texels[(y * blockSide + x) * 4 + c] = pixels[from + c];
        }
};

const packedLevel = (image: PixelImage, writeBlock: (typeof blockWriters)[BlockFamily][ImageUse]): PackedLevel => {
    const { columns: width, rows: height } = image;
    const channels = channelsOf(image);
    const data = new Uint8Array(Math.ceil(width / blockSide) * Math.ceil(height / blockSide) * blockBytes);
    const bits = new BlockBits(data);
    let start = 0;
    for (let top = 0; top < height; top += blockSide)
        for (let left = 0; left < width; left += blockSide) {
            readBlock(image, channels, left, top);
            writeBlock(texels, bits.begin(start));
            start += blockBytes;
        }
    return { width, height, data };
};

/**
 * An image packed, or as it is where its sides are no whole number of blocks, which no graphics card takes. One packed is let
 * go of, or its recipe would keep it as long as its worker lasts (see `recipe`).
 */
const packed = (image: PixelImage, family: BlockFamily, use: ImageUse): TextureImage => {
    if (image.columns % blockSide || image.rows % blockSide) return image;

    const levels: PackedLevel[] = [];
    let level = image;
    levels.push(packedLevel(level, blockWriters[family][use]));
    while (level.columns > 1 || level.rows > 1) {
        level = halved(level);
        levels.push(packedLevel(level, blockWriters[family][use]));
    }
    image.pixels = new Uint8Array();
    return { family, isColor: image.isColor, levels, mean: level };
};

/** A set with its images packed for a graphics card that reads the formats of `family`. */
export const packedSet = (
    { map, normalMap, roughnessMap }: TextureSet,
    family: BlockFamily,
): TextureSet<TextureImage> => ({
    map: packed(map, family, 'map'),
    normalMap: normalMap && packed(normalMap, family, 'normalMap'),
    roughnessMap: roughnessMap && packed(roughnessMap, family, 'roughnessMap'),
});
