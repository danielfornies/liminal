import { smoothstep } from '../../shared/math';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

export type PaintedSkyOptions = { seed: number; zenith: Rgb; horizon: Rgb; cloud: Rgb; shade: Rgb; cover: number };

/**
 * A fair-weather sky as a painter would lay it on a ceiling: flat blue deepening in broad patches, and
 * soft-edged cumulus with shaded undersides. Tiles, so a whole ceiling can be sky.
 */
export const paintedSkyTexture = (options: PaintedSkyOptions, size = 512): TextureSet => {
    const noise = new PeriodicNoise(options.seed);
    const canvas = new TexelCanvas(size).paint((texel, { u, v }) => {
        const depth = noise.fractal(u, v, 2, 3);
        const blue = mixRgb(options.horizon, options.zenith, smoothstep(0.3, 0.7, depth));
        const billow = noise.fractal(u, v, 3, 5);
        const threshold = 0.62 - options.cover * 0.2;
        const cloud = smoothstep(threshold, threshold + 0.12, billow);
        // The underside of a cloud is where its density falls away just below (higher v is lower down).
        const below = noise.fractal(u, (v + 0.018) % 1, 3, 5);
        const underside = smoothstep(0, 0.12, billow - below) * 0.6;
        const white = mixRgb(options.cloud, options.shade, underside);
        writeRgb(texel.color, mixRgb(blue, white, cloud));
        texel.relief = 0;
        texel.roughness = 1;
    });
    return canvas.toTextureSet(0);
};
