import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** Hotel corridor carpet: interlocking diamonds and medallions in two inks on a ground colour, worn in lanes. */
export const patternCarpetTexture = ({
    seed,
    ground,
    inks,
    size = 512,
}: {
    seed: number;
    ground: Rgb;
    inks: [Rgb, Rgb];
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const cellU = ((u * 4) % 1) - 0.5;
            const cellV = ((v * 4) % 1) - 0.5;
            const diamond = Math.abs(cellU) + Math.abs(cellV);
            const ring = Math.abs(Math.hypot(cellU, cellV) - 0.22) < 0.035;
            const lattice = Math.abs(diamond - 0.5) < 0.04;
            const petal = Math.abs(Math.sin(Math.atan2(cellV, cellU) * 4)) * 0.16 > Math.hypot(cellU, cellV) - 0.02;
            const ink = lattice ? inks[0] : ring || petal ? inks[1] : ground;
            const fibre = hashUnit(seed, x, y);
            const wear = noise.fractal(u, v, 2, 4);
            writeRgb(texel.color, mixRgb(ink, [0.5, 0.45, 0.4], wear * 0.25), 0.82 + fibre * 0.22);
            texel.relief = fibre;
            texel.roughness = 0.96;
        })
        .toTextureSet(1.2);
};

/** Damask wallpaper: a mirrored, flowing motif in a slightly glossier ink than its ground. */
export const damaskTexture = ({
    seed,
    ground,
    ink,
    size = 512,
}: {
    seed: number;
    ground: Rgb;
    ink: Rgb;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const cellU = Math.abs(((u * 3) % 1) - 0.5) * 2;
            const cellV = ((v * 2) % 1) * 2 - 1;
            const stem = Math.abs(cellU - 0.08 * Math.sin(cellV * 6)) < 0.04;
            const leaf =
                Math.hypot(cellU - 0.35 - 0.1 * Math.sin(cellV * 3), (cellV - 0.1) * 0.55) <
                0.22 + 0.06 * Math.sin(cellV * 9 + cellU * 4);
            const bloom = Math.hypot(cellU, cellV + 0.55) < 0.18 + 0.05 * Math.cos(Math.atan2(cellV + 0.55, cellU) * 6);
            const motif = stem || leaf || bloom;
            const age = noise.fractal(u, v, 2, 4);
            const stain = smoothstep(0.62, 0.9, noise.fractal(u, v, 1, 4)) * 0.3;
            writeRgb(texel.color, mixRgb(motif ? ink : ground, [0.4, 0.33, 0.2], stain), 0.94 + age * 0.08);
            texel.relief = motif ? 0.7 : 0.4;
            texel.roughness = motif ? 0.45 : 0.8;
        })
        .toTextureSet(1);
};

/** Boards side by side along u, with gaps, grain and per-board tone: sauna benches, floors, panelling. */
export const plankTexture = ({
    seed,
    color,
    boards = 6,
    gap = 0.04,
    contrast = 0.2,
    size = 512,
}: {
    seed: number;
    color: Rgb;
    boards?: number;
    /** Gap as a fraction of a board's width. */
    gap?: number;
    contrast?: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const board = Math.floor(v * boards);
            const local = (v * boards) % 1;
            const tone = hashUnit(seed, board);
            const offset = hashUnit(seed, board, 1);
            const warp = noise.fractal((u + offset) % 1, v, 2, 3, 16) * 4;
            const grain = 0.5 + 0.5 * Math.sin((local * 6 + warp) * Math.PI);
            const knot = smoothstep(0.86, 0.95, noise.sample((u + offset) % 1, v, 12, 12 * boards));
            const isGap = local < gap / 2 || local > 1 - gap / 2;
            writeRgb(
                texel.color,
                color,
                isGap ? 0.25 : 1 - contrast + contrast * (tone * 0.6 + grain * 0.5) - knot * 0.35,
            );
            texel.relief = isGap ? 0 : 0.7 + grain * 0.2;
            texel.roughness = isGap ? 1 : 0.62 + grain * 0.12;
        })
        .toTextureSet(1.5);
};
