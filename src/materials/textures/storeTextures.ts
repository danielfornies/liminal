import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** The furniture store's other finishes: terrazzo, painted brick, rugs, corrugated sheet, kitchen tile. */

/** Terrazzo: chips of marble in three colours set in cement, ground flat. Lanes worn in the polish are the material's `patches`. */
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
            writeRgb(texel.color, near ? chip : cement, near ? 1 : 0.96 + noise.sample(u, v, 64) * 0.06);
            texel.relief = near ? 0.6 : 0.5;
            texel.roughness = 0.28;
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

/** How a hung carpet is coloured: its field, its medallions and borders, and the pale wool drawn round both. */
export type CarpetColours = { field: Rgb; figure: Rgb; line: Rgb };

/**
 * A knotted carpet, a whole one to the repeat, twice as long as it is wide: three stepped medallions down its field,
 * little stars between them, and a broad border of hooked lozenges between two narrow guards.
 */
export const knottedCarpetTexture = (seed: number, colours: CarpetColours, columns = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const { field, figure, line } = colours;
    const knots = 96;
    return new TexelCanvas(columns, columns * 2)
        .paint((texel, { u, v, x, y }) => {
            // Worked knot by knot, so that every slope climbs in steps.
            const [cu, cv] = [(Math.floor(u * knots) + 0.5) / knots, (Math.floor(v * knots * 2) + 0.5) / knots];
            const edge = Math.min(cu, 1 - cu, cv, 2 - cv);
            const ink = (() => {
                if (edge < 0.02) return line;
                if (edge < 0.045 || (edge > 0.17 && edge < 0.195))
                    return (Math.floor((cu + cv) * 24) & 1) === 0 ? line : figure;
                if (edge < 0.17) {
                    const along = edge === Math.min(cu, 1 - cu) ? cv : cu;
                    const lozenge = Math.abs(((along * 7) % 1) - 0.5) * 0.9 + Math.abs(edge - 0.108) * 7;
                    return lozenge < 0.16 ? field : lozenge < 0.36 ? line : lozenge < 0.44 ? field : figure;
                }
                const down = (((cv - 0.2) / 1.6) * 3) % 1;
                const medallion = Math.abs(cu - 0.5) * 2.1 + Math.abs(down - 0.5) * 1.15;
                if (medallion < 0.13) return line;
                if (medallion < 0.3) return field;
                if (medallion < 0.34) return line;
                if (medallion < 0.5) return Math.abs(Math.sin(cu * 40) * Math.sin(cv * 40)) > 0.55 ? line : figure;
                if (medallion < 0.54) return line;
                const star = Math.abs(((cu * 11) % 1) - 0.5) + Math.abs(((cv * 11) % 1) - 0.5);
                return star < 0.2 ? line : field;
            })();
            const fuzz = hashUnit(seed, x, y);
            // The dye takes a little differently from one hank of wool to the next.
            const hank = (hashUnit(seed, Math.floor(v * 40), 3) - 0.5) * 0.12;
            writeRgb(texel.color, ink, 0.8 + fuzz * 0.16 + hank + (noise.fractal(u, v, 3, 3) - 0.5) * 0.12);
            texel.relief = fuzz * 0.7;
            texel.roughness = 1;
        })
        .toTextureSet(1);
};
