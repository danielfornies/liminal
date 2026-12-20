import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RepeatWrapping,
    RGBAFormat,
    SRGBColorSpace,
    type Texture,
} from 'three';
import type { PixelImage, TextureSet } from './TexelCanvas';

/** A texture set uploaded for the GPU. */
export type GpuTextures = { map: Texture; normalMap?: Texture; roughnessMap?: Texture };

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
