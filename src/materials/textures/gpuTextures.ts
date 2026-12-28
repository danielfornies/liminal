import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RepeatWrapping,
    RGBAFormat,
    RGFormat,
    SRGBColorSpace,
    type Texture,
} from 'three';
import { channelsOf, type PixelImage, type TextureSet } from './TexelCanvas';

/** A texture set uploaded for the GPU. */
export type GpuTextures = { map: DataTexture; normalMap?: DataTexture; roughnessMap?: DataTexture };

/** The mean of an image as one texel, reading one in so many. */
const meanTexel = (image: PixelImage): Uint8Array<ArrayBuffer> => {
    const data = image.pixels;
    const channels = channelsOf(image);
    const stride = channels * 97;
    const sum = new Array<number>(channels).fill(0);
    let count = 0;
    for (let index = 0; index < data.length; index += stride, count++)
        for (let channel = 0; channel < channels; channel++) sum[channel] += data[index + channel];
    return new Uint8Array(sum.map((total) => Math.round(total / Math.max(1, count))));
};

/** What each texture is drawn as once it is put away, worked out while the page still has its image. */
const means = new WeakMap<Texture, Uint8Array<ArrayBuffer>>();

/** Lets go of the page's copy of an image as soon as the graphics card has its own, which is the only one drawn. */
const letGo = (texture: Texture): void => {
    if (texture instanceof DataTexture) texture.image.data = null;
};

/** A tiling, mipmapped texture of an image, which the page keeps only until it is first drawn. */
export const toTexture = (image: PixelImage, anisotropy: number): DataTexture => {
    const format = channelsOf(image) === 2 ? RGFormat : RGBAFormat;
    const texture = new DataTexture(image.pixels, image.columns, image.rows, format);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    texture.colorSpace = image.isColor ? SRGBColorSpace : NoColorSpace;
    texture.needsUpdate = true;
    texture.onUpdate = letGo;
    means.set(texture, meanTexel(image));
    return texture;
};

export const toGpuTextures = (set: TextureSet, anisotropy: number): GpuTextures => ({
    map: toTexture(set.map, anisotropy),
    normalMap: set.normalMap && toTexture(set.normalMap, anisotropy),
    roughnessMap: set.roughnessMap && toTexture(set.roughnessMap, anisotropy),
});

/** The textures of a set, whichever it has, each with the image it is made of. */
const eachOf = (textures: GpuTextures, set: TextureSet): [DataTexture, PixelImage][] =>
    (['map', 'normalMap', 'roughnessMap'] as const).flatMap((name): [DataTexture, PixelImage][] => {
        const [texture, image] = [textures[name], set[name]];
        return texture && image ? [[texture, image]] : [];
    });

/** Every texture of a set. */
export const texturesOf = ({ map, normalMap, roughnessMap }: GpuTextures): DataTexture[] =>
    [map, normalMap, roughnessMap].filter((texture) => texture !== undefined);

/** The bytes a set's images take on the graphics card, their smaller copies for far off with them. */
export const bytesOf = (textures: GpuTextures): number =>
    texturesOf(textures).reduce(
        (sum, { format, image: { width, height } }) => sum + (width * height * (format === RGFormat ? 2 : 4) * 4) / 3,
        0,
    );

/** Draws `texture` from another image from now on, letting go of the one the graphics card holds. */
const redraw = (texture: DataTexture, { pixels, columns, rows }: Omit<PixelImage, 'isColor'>): void => {
    texture.dispose();
    texture.image = { data: pixels, width: columns, height: rows };
    texture.needsUpdate = true;
};

/** Puts a set's images away, on the graphics card and off it. Drawn all the same, each is its mean colour. */
export const shelve = (textures: GpuTextures): void => {
    for (const texture of texturesOf(textures))
        redraw(texture, { pixels: means.get(texture) ?? new Uint8Array(4), columns: 1, rows: 1 });
};

/** Gives a set put away its images back, freshly read, in the same textures its materials draw with. */
export const unshelve = (textures: GpuTextures, set: TextureSet): void => {
    for (const [texture, image] of eachOf(textures, set)) redraw(texture, image);
};
