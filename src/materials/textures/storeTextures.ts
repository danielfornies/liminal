import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** The furniture store's other finishes: terrazzo, painted brick, rugs, corrugated sheet, kitchen tile. */

/** Terrazzo: chips of marble in three colours set in cement, ground flat, a polish worn into lanes. */
export const terrazzoTexture = (seed: number, cement: Rgb, chips: Rgb[], size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, fx, fy }) => {
            const cell = 14;
            const [cx, cy] = [Math.floor(fx / cell), Math.floor(fy / cell)];
            const roll = hashUnit(seed, cx, cy);
            const [ox, oy] = [hashUnit(seed, cx, cy, 1) * cell, hashUnit(seed, cx, cy, 2) * cell];
            const radius = 1.5 + hashUnit(seed, cx, cy, 3) * 3.5;
            const near = Math.hypot((fx % cell) - ox, (fy % cell) - oy) < radius && roll < 0.7;
            const chip = chips[Math.floor(hashUnit(seed, cx, cy, 4) * chips.length)];
            const lane = smoothstep(0.55, 0.8, noise.fractal(u, v, 2, 3));
            writeRgb(
                texel.color,
                near ? chip : cement,
                (near ? 1 : 0.96 + noise.sample(u, v, 64) * 0.06) * (1 - lane * 0.06),
            );
            texel.relief = near ? 0.6 : 0.5;
            texel.roughness = 0.28 + lane * 0.3;
        })
        .toTextureSet(0.6);
};

/** Whitewashed brick: courses of old brick under lime wash, the red showing where the wash has worn. */
export const paintedBrickTexture = (seed: number, wash: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const brick: Rgb = [0.55, 0.28, 0.2];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const courses = 12;
            const row = Math.floor(v * courses);
            const [lu, lv] = [(((u * 6 + (row % 2) * 0.5) % 1) + 1) % 1, (v * courses) % 1];
            const mortar = lu < 0.04 || lu > 0.96 || lv < 0.1 || lv > 0.9;
            const worn = smoothstep(0.6, 0.82, noise.fractal(u, v, 5, 4)) * (mortar ? 0.2 : 1);
            const tone = 0.9 + hashUnit(seed, row, Math.floor(u * 6 + (row % 2) * 0.5)) * 0.14;
            writeRgb(texel.color, mixRgb(wash, brick, worn * 0.7), (mortar ? 0.85 : 1) * tone);
            texel.relief = mortar ? 0 : 0.6;
            texel.roughness = 0.9;
        })
        .toTextureSet(2);
};

/** Square ceramic wall tile with a coloured glaze and a dark joint, as in the display kitchens. */
export const kitchenTileTexture = (seed: number, glaze: Rgb, columns = 8, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [cu, cv] = [u * columns, v * columns];
            const [lu, lv] = [cu % 1, cv % 1];
            const joint = Math.min(lu, 1 - lu, lv, 1 - lv) < 0.035;
            const bevel = smoothstep(0.035, 0.1, Math.min(lu, 1 - lu, lv, 1 - lv));
            const tone = 0.94 + hashUnit(seed, Math.floor(cu), Math.floor(cv)) * 0.1;
            writeRgb(texel.color, glaze, (joint ? 0.55 : tone) * (0.97 + noise.sample(u, v, 48) * 0.05));
            texel.relief = joint ? 0 : 0.5 + bevel * 0.3;
            texel.roughness = joint ? 0.9 : 0.2;
        })
        .toTextureSet(1.2);
};

/** A woven rug: a field of two-tone stripes in a border, wool fuzz over all. */
export const rugTexture = (seed: number, ground: Rgb, stripe: Rgb, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const border = Math.min(u, 1 - u, v, 1 - v) < 0.1;
            const band = Math.floor(v * 10) % 2 === 0;
            const diamond = Math.abs(((u * 4) % 1) - 0.5) + Math.abs(((v * 4) % 1) - 0.5) < 0.3;
            const ink = border ? stripe : band && diamond ? stripe : ground;
            const fuzz = hashUnit(seed, x, y);
            writeRgb(texel.color, ink, 0.84 + fuzz * 0.2 + (noise.fractal(u, v, 3, 3) - 0.5) * 0.1);
            texel.relief = fuzz * 0.7;
            texel.roughness = 1;
        })
        .toTextureSet(1.2);
};

/** Galvanised corrugated sheet, ribs along v, a little rust at the laps. */
export const corrugatedTexture = (seed: number, color: Rgb, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const rib = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 8);
            const rust = smoothstep(0.62, 0.85, noise.fractal(u, v, 4, 3)) * 0.4;
            writeRgb(texel.color, mixRgb(color, [0.5, 0.3, 0.18], rust), 0.78 + rib * 0.3);
            texel.relief = rib;
            texel.roughness = 0.45 + rust;
        })
        .toTextureSet(2);
};
