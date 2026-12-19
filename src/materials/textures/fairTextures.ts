import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type PaintOptions = { seed: number; color: Rgb; size?: number };

/**
 * Hoarding boards painted a bright colour long ago: wide vertical boards, the paint chalked and flaking
 * off in patches to grey wood, a streak of rust under every nail.
 */
export const hoardingTexture = ({ seed, color, size = 512, boards = 4 }: PaintOptions & { boards?: number }) => {
    const noise = new PeriodicNoise(seed);
    const wood: Rgb = [0.34, 0.3, 0.25];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const board = Math.floor(u * boards);
            const local = u * boards - board;
            const seam = smoothstep(0.045, 0.01, Math.min(local, 1 - local));
            const tone = 0.88 + hashUnit(seed, board) * 0.24;
            const flake = smoothstep(0.52, 0.66, noise.fractal(u, v, 3, 4) + (hashUnit(seed, board, 7) - 0.5) * 0.25);
            const grain = noise.sample(u * 0.3 + board * 0.17, v, 6, 90);
            const streak = smoothstep(0.7, 1, noise.sample(u, v, boards * 6, 3)) * 0.3;
            const chalk = 0.15 + noise.fractal(u, v, 5, 3) * 0.2;
            const paint = mixRgb(color, [0.82, 0.8, 0.74], chalk);
            const base = mixRgb(paint, mixRgb(wood, [0.2, 0.17, 0.14], grain * 0.6), flake);
            writeRgb(texel.color, base, (tone - seam * 0.55 - streak) * (0.94 + (hashUnit(seed, x, y) - 0.5) * 0.06));
            texel.relief = 0.6 - seam * 0.5 - flake * 0.2 + grain * 0.15;
            texel.roughness = flake > 0.5 ? 0.95 : 0.7 + chalk * 0.2;
        })
        .toTextureSet(1.8);
};

/** Corrugated tin: ridged sheets rusted brown from every seam and edge, the grey of bare zinc between. */
export const corrugatedTinTexture = ({ seed, color, size = 512, ridges = 10 }: PaintOptions & { ridges?: number }) => {
    const noise = new PeriodicNoise(seed);
    const rust: Rgb = [0.42, 0.2, 0.1];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const wave = 0.5 + 0.5 * Math.sin(u * ridges * Math.PI * 2);
            const sheet = Math.floor(v * 2);
            const lap = smoothstep(0.05, 0, Math.abs(v * 2 - Math.round(v * 2)));
            const bloom = smoothstep(0.45, 0.78, noise.fractal(u, v, 3, 5) + lap * 0.25 + (1 - wave) * 0.08);
            const speck = hashUnit(seed, x, y);
            const base = mixRgb(color, rust, bloom * 0.9);
            writeRgb(
                texel.color,
                base,
                0.62 + wave * 0.38 - lap * 0.3 + (speck - 0.5) * 0.08 + hashUnit(seed, sheet) * 0.06,
            );
            texel.relief = wave * 0.8 - lap * 0.3 + bloom * 0.1;
            texel.roughness = 0.45 + bloom * 0.5;
        })
        .toTextureSet(2.6);
};

/** Tent canvas: a coarse weave, stained in patches and mildewed along its folds. */
export const canvasTexture = ({ seed, color, size = 512 }: PaintOptions) => {
    const noise = new PeriodicNoise(seed);
    const mildew: Rgb = [0.18, 0.22, 0.16];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const warp = 0.5 + 0.5 * Math.sin(u * 128 * Math.PI * 2);
            const weft = 0.5 + 0.5 * Math.sin(v * 128 * Math.PI * 2);
            const weave = (warp + weft) * 0.5;
            const stain = noise.fractal(u, v, 3, 4);
            const fold = smoothstep(0.012, 0.002, Math.abs(noise.fractal(u, v, 2, 3, 3) - 0.5));
            const base = mixRgb(
                mixRgb(color, mildew, smoothstep(0.58, 0.8, stain) * 0.7),
                [0.2, 0.18, 0.14],
                fold * 0.4,
            );
            writeRgb(texel.color, base, 0.78 + weave * 0.2 + stain * 0.12 + (hashUnit(seed, x, y) - 0.5) * 0.05);
            texel.relief = weave * 0.6 - fold * 0.4;
            texel.roughness = 0.92;
        })
        .toTextureSet(1.5);
};

/** Black-painted board with a bloom of flaked, blistered paint and a few pale scratches, for a ghost train's face. */
export const blackLacquerTexture = ({ seed, color, size = 256 }: PaintOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const blister = smoothstep(0.6, 0.75, noise.fractal(u, v, 5, 4));
            const scratch = smoothstep(0.012, 0.002, Math.abs(noise.fractal(u * 0.4, v, 4, 3, 24) - 0.5));
            writeRgb(
                texel.color,
                mixRgb(color, [0.35, 0.3, 0.28], blister * 0.4 + scratch * 0.5),
                0.9 + (hashUnit(seed, x, y) - 0.5) * 0.1,
            );
            texel.relief = 0.5 + blister * 0.3 - scratch * 0.3;
            texel.roughness = 0.35 + blister * 0.5;
        })
        .toTextureSet(1.4);
};
