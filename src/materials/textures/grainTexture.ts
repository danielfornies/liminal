import { clamp } from '../../shared/math';
import { PeriodicNoise } from './PeriodicNoise';
import type { PixelImage } from './TexelCanvas';

/** The encoded value that means "no change" in every channel of the grain. */
const centre = 128;

/** How many standard deviations of each channel fit between its centre and either end of a byte. */
const spread = 3;

const grainSeed = 0x6a41;

/** Spreads `values` round {@link centre}, so three standard deviations reach the ends of a byte. */
const encode = (values: Float32Array, pixels: Uint8Array, channel: number): void => {
    let mean = 0;
    for (const value of values) mean += value;
    mean /= values.length;
    let variance = 0;
    for (const value of values) variance += (value - mean) ** 2;
    const scale = (centre - 1) / spread / Math.sqrt(variance / values.length || 1);
    values.forEach((value, i) => {
        pixels[i * 4 + channel] = clamp(Math.round(centre + (value - mean) * scale), 0, 255);
    });
};

/** The fine relief's slope along `u` and `v` in texels, wrapping round the image's edges. */
const slopesOf = (height: Float32Array, size: number): [Float32Array, Float32Array] => {
    const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
    const alongU = new Float32Array(height.length);
    const alongV = new Float32Array(height.length);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            alongU[y * size + x] = at(x + 1, y) - at(x - 1, y);
            alongV[y * size + x] = at(x, y + 1) - at(x, y - 1);
        }
    }
    return [alongU, alongV];
};

/**
 * The fine grain and broad mottling every lit surface has close to, as one tiling image of linear data, each
 * channel centred on 128 and averaging to it, so its smaller mipmaps fade to no change at all. Red and green
 * are the slope of a fine relief along `u` and `v`, blue a speckle of the surface's colour, and alpha a
 * mottling broad enough to be read from a sample many times coarser (see `materials/nodes/grain.ts`).
 */
export const grainImage = (size = 512): PixelImage => {
    const noise = new PeriodicNoise(grainSeed);
    const height = new Float32Array(size * size);
    const speckle = new Float32Array(size * size);
    const mottle = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
        const u = ((i % size) + 0.5) / size;
        const v = (Math.floor(i / size) + 0.5) / size;
        height[i] = noise.fractal(u, v, 24, 4) + 0.35 * noise.sample(u, v, size / 2);
        speckle[i] = noise.fractal(u + 0.37, v + 0.61, 40, 3) + 0.6 * height[i];
        mottle[i] = noise.fractal(u + 0.13, v + 0.29, 3, 5);
    }
    const pixels = new Uint8Array(size * size * 4);
    const [alongU, alongV] = slopesOf(height, size);
    encode(alongU, pixels, 0);
    encode(alongV, pixels, 1);
    encode(speckle, pixels, 2);
    encode(mottle, pixels, 3);
    return { columns: size, rows: size, pixels, isColor: false };
};
