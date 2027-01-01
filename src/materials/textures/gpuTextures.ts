import {
    CompressedTexture,
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RED_GREEN_RGTC2_Format,
    RepeatWrapping,
    RGBA_ASTC_4x4_Format,
    RGBA_BPTC_Format,
    RGBAFormat,
    RGFormat,
    SRGBColorSpace,
    UnsignedByteType,
} from 'three';
import type { Renderer } from 'three/webgpu';
import { type BlockFamily, isPacked, type PackedImage, type PackedLevel, type TextureImage } from './packedImage';
import { channelsOf, type PixelImage, type TextureSet } from './TexelCanvas';

/** An image on the graphics card, packed or not. */
type GpuTexture = DataTexture | CompressedTexture;

/** A texture set uploaded for the GPU. */
export type GpuTextures = TextureSet<GpuTexture>;

/** The family of packed formats a graphics card reads, the finer one where it reads both, or neither. */
export const blockFamilyOf = (renderer: Pick<Renderer, 'hasFeature'>): BlockFamily | undefined => {
    if (renderer.hasFeature('texture-compression-bc')) return 'bc';

    return renderer.hasFeature('texture-compression-astc') ? 'astc' : undefined;
};

/** The mean of an image as one texel, reading one in so many. */
const meanTexel = (image: PixelImage): PixelImage => {
    const data = image.pixels;
    const channels = channelsOf(image);
    const stride = channels * 97;
    const sum = new Array<number>(channels).fill(0);
    let count = 0;
    for (let index = 0; index < data.length; index += stride, count++)
        for (let channel = 0; channel < channels; channel++) sum[channel] += data[index + channel];
    const pixels = new Uint8Array(sum.map((total) => Math.round(total / Math.max(1, count))));
    return { columns: 1, rows: 1, pixels, isColor: image.isColor };
};

/** What each texture is drawn as once it is put away, worked out while the page still has its image. */
const means = new WeakMap<GpuTexture, TextureImage>();

/** The last of an image's sizes as a whole block, the least a packed texture may be. */
const meanBlock = (image: PackedImage): PackedImage => {
    const [{ data }] = image.levels.slice(-1);
    return { ...image, levels: [{ width: 4, height: 4, data }] };
};

const nothing = new Uint8Array();

/** Gives `texture` an image to draw from, in the form it was made for. */
const giveImage = (texture: GpuTexture, image: TextureImage): void => {
    if (texture instanceof DataTexture) {
        if (isPacked(image)) throw new Error('A packed image was given to a texture that is not');

        texture.image = { data: image.pixels, width: image.columns, height: image.rows };
    } else {
        if (!isPacked(image)) throw new Error('A packed texture was given an image that is not');

        const [{ width, height }] = image.levels;
        texture.image = { width, height };
        texture.mipmaps = image.levels;
    }
    texture.needsUpdate = true;
};

/** Lets go of the page's copy of a texture's image as soon as the graphics card has its own, which is the only one drawn. */
const letGo = (texture: GpuTexture): void => {
    if (texture instanceof DataTexture) texture.image.data = null;
    else texture.mipmaps = texture.mipmaps?.map((level): PackedLevel => ({ ...level, data: nothing }));
};

/** The format a packed image is in. Two channels alone are packed apart by `bc`, and `astc` has one format for all. */
const packedFormatOf = ({ family, isColor }: PackedImage) => {
    if (family === 'astc') return RGBA_ASTC_4x4_Format;

    return isColor ? RGBA_BPTC_Format : RED_GREEN_RGTC2_Format;
};

/** A tiling, mipmapped texture of an image, which the page keeps only until it is first drawn. */
export const toTexture = (image: TextureImage, anisotropy: number): GpuTexture => {
    const texture = isPacked(image)
        ? new CompressedTexture([], 4, 4, packedFormatOf(image), UnsignedByteType)
        : new DataTexture(null, 1, 1, channelsOf(image) === 2 ? RGFormat : RGBAFormat);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = !isPacked(image);
    texture.anisotropy = anisotropy;
    texture.colorSpace = image.isColor ? SRGBColorSpace : NoColorSpace;
    texture.onUpdate = () => letGo(texture);
    giveImage(texture, image);
    means.set(texture, isPacked(image) ? meanBlock(image) : meanTexel(image));
    return texture;
};

export const toGpuTextures = (set: TextureSet<TextureImage>, anisotropy: number): GpuTextures => ({
    map: toTexture(set.map, anisotropy),
    normalMap: set.normalMap && toTexture(set.normalMap, anisotropy),
    roughnessMap: set.roughnessMap && toTexture(set.roughnessMap, anisotropy),
});

/** The textures of a set, whichever it has, each with the image it is made of. */
const eachOf = (textures: GpuTextures, set: TextureSet<TextureImage>): [GpuTexture, TextureImage][] =>
    (['map', 'normalMap', 'roughnessMap'] as const).flatMap((name): [GpuTexture, TextureImage][] => {
        const [texture, image] = [textures[name], set[name]];
        return texture && image ? [[texture, image]] : [];
    });

/** Every texture of a set. */
export const texturesOf = ({ map, normalMap, roughnessMap }: GpuTextures): GpuTexture[] =>
    [map, normalMap, roughnessMap].filter((texture) => texture !== undefined);

/** The bytes each texel takes on the graphics card. */
const bytesPerTexel = (texture: GpuTexture): number => {
    if (texture instanceof CompressedTexture) return 1;

    return texture.format === RGFormat ? 2 : 4;
};

/** The bytes a set's images take on the graphics card, their smaller copies for far off with them. */
export const bytesOf = (textures: GpuTextures): number =>
    texturesOf(textures).reduce((sum, texture) => {
        const { width, height } = texture.image;
        return sum + (width * height * bytesPerTexel(texture) * 4) / 3;
    }, 0);

/** Draws `texture` from another image from now on, letting go of the one the graphics card holds. */
const redraw = (texture: GpuTexture, image: TextureImage): void => {
    texture.dispose();
    giveImage(texture, image);
};

/** Puts a set's images away, on the graphics card and off it. Drawn all the same, each is its mean colour. */
export const shelve = (textures: GpuTextures): void => {
    for (const texture of texturesOf(textures)) {
        const mean = means.get(texture);
        if (mean) redraw(texture, mean);
    }
};

/** Gives a set put away its images back, freshly read, in the same textures its materials draw with. */
export const unshelve = (textures: GpuTextures, set: TextureSet<TextureImage>): void => {
    for (const [texture, image] of eachOf(textures, set)) redraw(texture, image);
};
