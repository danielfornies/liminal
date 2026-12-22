import { hashUnit } from '../../shared/random';
import { type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type SurfaceOptions = { seed: number; color: Rgb; size?: number };

/** Trowelled plaster or old paint: soft mottling and fine grit. Damp stains are the material's `patches`. */
export const plasterTexture = ({ seed, color, size = 512 }: SurfaceOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const mottle = noise.fractal(u, v, 4, 5);
            const grit = noise.sample(u, v, 256);
            writeRgb(texel.color, color, 1 + (mottle - 0.5) * 0.12 + (grit - 0.5) * 0.02);
            texel.relief = noise.fractal(u, v, 32, 3) * 0.6 + grit * 0.4;
            texel.roughness = 0.78 + mottle * 0.18;
        })
        .toTextureSet(1.2);
};

/** Commercial loop-pile carpet with traffic wear. */
export const carpetTexture = ({ seed, color, size = 512 }: SurfaceOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const fibre = hashUnit(seed, x, y);
            const loop = 0.5 + 0.5 * Math.sin((x * Math.PI) / 2) * Math.sin((y * Math.PI) / 2);
            const wear = noise.fractal(u, v, 3, 4);
            writeRgb(texel.color, color, 0.8 + fibre * 0.22 + loop * 0.06 + (wear - 0.5) * 0.22);
            texel.relief = fibre * 0.55 + loop * 0.45;
            texel.roughness = 0.97;
        })
        .toTextureSet(1.5);
};

/** Faded vertical-stripe wallpaper with a small diamond motif. Water stains are the material's `patches`. */
export const wallpaperTexture = ({ seed, color, size = 512 }: SurfaceOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const stripe = (u * 8) % 1;
            const band = stripe < 0.5 ? 1 : 0.965;
            const seam = Math.min(stripe, Math.abs(stripe - 0.5), 1 - stripe) < 0.006 ? 0.93 : 1;
            const cellU = ((u * 16) % 1) - 0.5;
            const cellV = ((v * 16) % 1) - 0.5;
            const motif = Math.abs(cellU) + Math.abs(cellV) < 0.16 ? 1.05 : 1;
            writeRgb(texel.color, color, band * seam * motif * (0.97 + noise.sample(u, v, 64) * 0.06));
            texel.relief = noise.sample(u, v, 128) * 0.4 + (motif > 1 ? 0.3 : 0);
            texel.roughness = 0.82;
        })
        .toTextureSet(0.8);
};

/** Woven fabric, as on cubicle partitions and office chairs. */
export const fabricTexture = ({ seed, color, size = 256 }: SurfaceOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const weave = ((x >> 1) + (y >> 1)) % 2;
            const fuzz = hashUnit(seed, x, y);
            writeRgb(texel.color, color, 0.88 + weave * 0.06 + fuzz * 0.08 + (noise.fractal(u, v, 4, 3) - 0.5) * 0.1);
            texel.relief = weave * 0.6 + fuzz * 0.4;
            texel.roughness = 1;
        })
        .toTextureSet(1.2);
};
