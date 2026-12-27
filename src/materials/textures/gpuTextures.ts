import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RepeatWrapping,
    RGBAFormat,
    SRGBColorSpace,
} from 'three';
import type { PixelImage, TextureSet } from './TexelCanvas';

/** A texture set uploaded for the GPU. */
export type GpuTextures = { map: DataTexture; normalMap?: DataTexture; roughnessMap?: DataTexture };

/** A tiling, mipmapped texture of an image. */
export const toTexture = (image: PixelImage, anisotropy: number): DataTexture => {
    const texture = new DataTexture(image.pixels, image.columns, image.rows, RGBAFormat);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    texture.colorSpace = image.isColor ? SRGBColorSpace : NoColorSpace;
    texture.needsUpdate = true;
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

/** Draws `texture` from another image from now on, letting go of the one the graphics card holds. */
const redraw = (texture: DataTexture, { pixels, columns, rows }: Omit<PixelImage, 'isColor'>): void => {
    texture.dispose();
    texture.image = { data: pixels, width: columns, height: rows };
    texture.needsUpdate = true;
};

/** The mean of an image as one texel, reading one in so many. */
const meanTexel = (data: ArrayLike<number>): Uint8Array<ArrayBuffer> => {
    const stride = 4 * 97;
    const sum = [0, 0, 0, 0];
    let count = 0;
    for (let index = 0; index + 3 < data.length; index += stride, count++)
        for (let channel = 0; channel < 4; channel++) sum[channel] += data[index + channel];
    return new Uint8Array(sum.map((total) => Math.round(total / Math.max(1, count))));
};

/** Puts a set's images away, on the graphics card and off it. Drawn all the same, each is its mean colour. */
export const shelve = (textures: GpuTextures): void => {
    for (const texture of texturesOf(textures))
        redraw(texture, { pixels: meanTexel(texture.image.data ?? []), columns: 1, rows: 1 });
};

/** Gives a set put away its images back, freshly read, in the same textures its materials draw with. */
export const unshelve = (textures: GpuTextures, set: TextureSet): void => {
    for (const [texture, image] of eachOf(textures, set)) redraw(texture, image);
};
