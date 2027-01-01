import type { Likeness } from './likenesses';
import { paintPhoto, photo, photoTexel } from './surfacePhotos';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** A likeness's photograph as it was taken, to be wrapped round the thing itself. */
export const wrappedPhotoTexture = (id: Likeness, size = 512): TextureSet => {
    const surface = photo(id, 1 / size);
    const sample = photoTexel();
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            paintPhoto(texel, surface, surface.sample(u, v, sample), surface.mean);
            texel.relief = 0.5;
        })
        .toTextureSet(1);
};
