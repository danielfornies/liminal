import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** Woven checks: broad bands crossing at right angles over a twill, as on a blanket or a shirt. */
export const tartanTexture = ({
    seed,
    ground,
    bands,
    size = 256,
}: {
    seed: number;
    ground: Rgb;
    bands: [Rgb, Rgb];
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const band = (t: number): number => {
        const phase = (t * 2) % 1;
        if (phase < 0.12) return 1;
        if (phase > 0.4 && phase < 0.5) return 2;
        return 0;
    };
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const [a, b] = [band(u), band(v)];
            const ink = a && b ? mixRgb(bands[0], bands[1], 0.5) : a || b ? bands[(a || b) - 1] : ground;
            const twill = ((x + y) >> 1) % 2;
            const fuzz = hashUnit(seed, x, y);
            writeRgb(texel.color, ink, 0.86 + twill * 0.07 + fuzz * 0.08 + (noise.fractal(u, v, 3, 3) - 0.5) * 0.12);
            texel.relief = twill * 0.5 + fuzz * 0.4;
            texel.roughness = 1;
        })
        .toTextureSet(1.1);
};

/** Mattress ticking: narrow stripes down a coarse weave, worn at the folds. */
export const tickingTexture = ({
    seed,
    ground,
    stripe,
    size = 256,
}: {
    seed: number;
    ground: Rgb;
    stripe: Rgb;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const cell = (u * 12) % 1;
            const inked = cell < 0.28 || (cell > 0.5 && cell < 0.58);
            const weave = (x + (y >> 1)) % 2;
            const worn = smoothstep(0.6, 0.9, noise.fractal(u, v, 2, 4)) * 0.25;
            writeRgb(texel.color, mixRgb(inked ? stripe : ground, [0.55, 0.5, 0.42], worn), 0.9 + weave * 0.08);
            texel.relief = weave * 0.6;
            texel.roughness = 1;
        })
        .toTextureSet(1);
};

/** A flat-woven rug: stepped diamonds in bands of two inks across a ground, frayed at nothing in particular. */
export const kilimTexture = ({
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
            const row = Math.floor(v * 6);
            const cellU = ((u * 3 + row * 0.5) % 1) - 0.5;
            const cellV = ((v * 6) % 1) - 0.5;
            const step = Math.floor((Math.abs(cellU) + Math.abs(cellV)) * 8) / 8;
            const diamond = step < 0.3;
            const edge = Math.abs(((v * 6) % 1) - 0.5) > 0.46;
            const ink = edge ? inks[1] : diamond ? (step < 0.15 ? inks[1] : inks[0]) : ground;
            const weft = (y % 2) * 0.05;
            const fibre = hashUnit(seed, x, y);
            writeRgb(
                texel.color,
                mixRgb(ink, [0.5, 0.45, 0.4], noise.fractal(u, v, 2, 4) * 0.25),
                0.84 + weft + fibre * 0.16,
            );
            texel.relief = fibre * 0.7;
            texel.roughness = 0.97;
        })
        .toTextureSet(1);
};

/** Cork board: pale flecks and dark pits in a warm brown. */
export const corkTexture = ({ seed, color, size = 256 }: { seed: number; color: Rgb; size?: number }): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const fleck = hashUnit(seed, x >> 1, y >> 1);
            const pit = smoothstep(0.7, 0.85, noise.sample(u, v, 28, 28));
            const tone = 0.8 + fleck * 0.3 - pit * 0.35 + (noise.fractal(u, v, 2, 5) - 0.5) * 0.2;
            writeRgb(texel.color, color, tone);
            texel.relief = 0.5 + fleck * 0.3 - pit * 0.5;
            texel.roughness = 0.95;
        })
        .toTextureSet(1.4);
};
