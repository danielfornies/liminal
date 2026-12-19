import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';
import type { TileSwatch } from './tileTexture';

/**
 * The surfaces of the baths that a plain grid of tiles cannot make: zellige stars, terrazzo, wet pebbles,
 * fish-scale and hexagonal tile.
 */

const pickFrom = (swatches: readonly TileSwatch[], unit: number): Rgb => {
    const total = swatches.reduce((sum, swatch) => sum + swatch.weight, 0);
    let remaining = unit * total;
    for (const swatch of swatches) {
        remaining -= swatch.weight;
        if (remaining <= 0) return swatch.color;
    }
    return swatches[swatches.length - 1].color;
};

/** A glazed tile's gloss in the texel: its colour, a bevelled edge and a little tone from the glaze. */
const glaze = (
    texel: { color: Rgb; relief: number; roughness: number },
    color: Rgb,
    edge: number,
    unit: number,
    roughness: readonly [number, number],
) => {
    writeRgb(texel.color, color, 0.94 + unit * 0.1);
    texel.relief = 0.35 + 0.65 * edge + (unit - 0.5) * 0.04;
    texel.roughness = roughness[0] + (roughness[1] - roughness[0]) * (unit * 0.6 + (1 - edge) * 0.4);
};

const lay = (texel: { color: Rgb; relief: number; roughness: number }, color: Rgb, roughness: number) => {
    writeRgb(texel.color, color);
    texel.relief = 0;
    texel.roughness = roughness;
};

/**
 * Zellige: eight-pointed stars of glazed clay in two colours on a plain ground, a small diamond at every
 * corner where four stars meet, each tile cut and set by hand, its glaze a little uneven.
 */
export const zelligeTexture = (options: {
    seed: number;
    stars: readonly TileSwatch[];
    ground: readonly TileSwatch[];
    diamond: Rgb;
    grout: Rgb;
    cells?: number;
    size?: number;
}): TextureSet => {
    const { seed, cells = 4, size = 512 } = options;
    const noise = new PeriodicNoise(seed);
    const reach = 0.36;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [cu, cv] = [u * cells, v * cells];
            const [column, row] = [Math.floor(cu), Math.floor(cv)];
            const [x, y] = [cu - column - 0.5, cv - row - 0.5];
            const tileHash = hash(seed, column, row);
            const unit = (tileHash & 1023) / 1023;
            const square = Math.max(Math.abs(x), Math.abs(y));
            const turned = (Math.abs(x) + Math.abs(y)) * Math.SQRT1_2;
            const inside = Math.max(reach - square, reach - turned);
            const corner = 0.5 - Math.max(Math.abs(Math.abs(x) - 0.5), Math.abs(Math.abs(y) - 0.5));
            const diamondDistance = 0.17 - (0.5 - Math.abs(x) + (0.5 - Math.abs(y)));
            const wear = noise.fractal(u, v, 6, 3);
            const roughness = [0.08, 0.22] as const;
            if (Math.abs(inside) < 0.012 || (corner >= 0 && Math.abs(diamondDistance) < 0.012)) {
                lay(texel, options.grout, 0.8);
                return;
            }
            if (inside > 0) {
                glaze(texel, pickFrom(options.stars, unit), smoothstep(0.012, 0.05, inside), wear, roughness);
            } else if (diamondDistance > 0) {
                glaze(texel, options.diamond, smoothstep(0.012, 0.05, diamondDistance), wear, roughness);
            } else {
                glaze(texel, pickFrom(options.ground, unit), smoothstep(0.012, 0.05, -inside), wear, roughness);
            }
        })
        .toTextureSet(2.4);
};

/** Terrazzo: chips of stone in several colours set in a pale matrix and ground flat, a few streaks of wear. */
export const terrazzoTexture = (options: {
    seed: number;
    base: Rgb;
    chips: readonly Rgb[];
    /** Chips per repeat along a side. */
    density?: number;
    size?: number;
}): TextureSet => {
    const { seed, density = 26, size = 512 } = options;
    const noise = new PeriodicNoise(seed);
    const chipAt = (column: number, row: number) => {
        const wrapped = [((column % density) + density) % density, ((row % density) + density) % density];
        const h = hash(seed, wrapped[0], wrapped[1]);
        const unit = (n: number) => ((h >>> n) & 255) / 255;
        return {
            x: column + 0.2 + unit(0) * 0.6,
            y: row + 0.2 + unit(8) * 0.6,
            radius: 0.1 + unit(16) * 0.2,
            present: unit(24) < 0.58,
            color: options.chips[Math.floor(unit(4) * options.chips.length) % options.chips.length],
            stretch: 0.6 + unit(12) * 0.8,
        };
    };
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [px, py] = [u * density, v * density];
            const [column, row] = [Math.floor(px), Math.floor(py)];
            let chipColor: Rgb | undefined;
            let depth = 0;
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const chip = chipAt(column + dx, row + dz);
                    if (!chip.present) continue;

                    const wobble = 1 + (noise.sample(px / density, py / density, 40) - 0.5) * 0.5;
                    const distance = Math.hypot((px - chip.x) * chip.stretch, (py - chip.y) / chip.stretch) / wobble;
                    if (distance < chip.radius && chip.radius - distance > depth) {
                        depth = chip.radius - distance;
                        chipColor = chip.color;
                    }
                }
            }
            const mottle = noise.fractal(u, v, 5, 3);
            const grit = noise.sample(u, v, 200);
            if (chipColor) {
                writeRgb(texel.color, chipColor, 0.92 + grit * 0.12);
                texel.roughness = 0.18 + grit * 0.1;
            } else {
                writeRgb(texel.color, options.base, 0.94 + mottle * 0.1 + (grit - 0.5) * 0.03);
                texel.roughness = 0.32 + mottle * 0.2;
            }
            texel.relief = Math.min(1, 0.4 + depth * 1.2 + grit * 0.03);
        })
        .toTextureSet(1.2);
};

/** Wet river pebbles bedded close in dark mortar, each domed and a little different in colour. */
export const pebbleTexture = (options: {
    seed: number;
    pebbles: readonly TileSwatch[];
    mortar: Rgb;
    /** Pebbles along a side of the repeat. */
    count?: number;
    size?: number;
}): TextureSet => {
    const { seed, count = 14, size = 512 } = options;
    const noise = new PeriodicNoise(seed);
    const pointOf = (column: number, row: number): [number, number, number] => {
        const wrapped = [((column % count) + count) % count, ((row % count) + count) % count];
        const h = hash(seed, wrapped[0], wrapped[1]);
        return [column + 0.15 + ((h & 255) / 255) * 0.7, row + 0.15 + (((h >>> 8) & 255) / 255) * 0.7, wrapped[0]];
    };
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [px, py] = [u * count, v * count];
            const [column, row] = [Math.floor(px), Math.floor(py)];
            let nearest = Number.POSITIVE_INFINITY;
            let second = Number.POSITIVE_INFINITY;
            let owner: [number, number] = [0, 0];
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const [x, y] = pointOf(column + dx, row + dz);
                    const distance = Math.hypot(px - x, py - y);
                    if (distance < nearest) {
                        second = nearest;
                        nearest = distance;
                        owner = [column + dx, row + dz];
                    } else if (distance < second) second = distance;
                }
            }
            const gap = second - nearest;
            const unit = hashUnit(seed, owner[0] + count * 8, owner[1] + count * 8);
            const dome = smoothstep(0.02, 0.4, gap);
            const speck = noise.sample(u, v, 150);
            if (dome < 0.06) {
                lay(texel, options.mortar, 0.9);
                return;
            }
            writeRgb(
                texel.color,
                pickFrom(options.pebbles, unit),
                (0.78 + dome * 0.28 + (speck - 0.5) * 0.08) * (0.94 + unit * 0.12),
            );
            texel.relief = 0.2 + dome * 0.8;
            texel.roughness = 0.12 + (1 - dome) * 0.3 + speck * 0.08;
        })
        .toTextureSet(3.2);
};

/**
 * Fish-scale tile: rows of rounded scales, each overlapping the one above, in a few glazes. `columns` scales
 * across a repeat, twice as many rows.
 */
export const scaleTileTexture = (options: {
    seed: number;
    swatches: readonly TileSwatch[];
    grout: Rgb;
    columns?: number;
    size?: number;
}): TextureSet => {
    const { seed, columns = 8, size = 512 } = options;
    const halfRows = columns * 2;
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [px, py] = [u * columns, v * halfRows * 0.5];
            let found = -1;
            let cx = 0;
            let cy = 0;
            const base = Math.floor(py * 2);
            for (let half = base + 1; half >= base - 1; half--) {
                const centreY = half * 0.5;
                const offset = (((half % halfRows) + halfRows) % halfRows) % 2 ? 0.5 : 0;
                const column = Math.round(px - 0.5 - offset);
                const centreX = column + 0.5 + offset;
                if (Math.hypot(px - centreX, py - centreY) < 0.5) {
                    found = half;
                    cx = centreX;
                    cy = centreY;
                    break;
                }
            }
            const distance = found < 0 ? 1 : Math.hypot(px - cx, py - cy);
            const edge = 0.5 - distance;
            if (found < 0 || edge < 0.02) {
                lay(texel, options.grout, 0.85);
                return;
            }
            const wrappedColumn = ((Math.floor(cx) % columns) + columns) % columns;
            const unit = hashUnit(seed, wrappedColumn, ((found % halfRows) + halfRows) % halfRows);
            glaze(
                texel,
                pickFrom(options.swatches, unit),
                smoothstep(0.02, 0.09, edge),
                noise.fractal(u, v, 6, 3),
                [0.06, 0.2],
            );
        })
        .toTextureSet(2.6);
};

/** Hexagonal tile, `columns` across, each its own glaze. Rows are squashed to fit the repeat. */
export const hexTileTexture = (options: {
    seed: number;
    swatches: readonly TileSwatch[];
    grout: Rgb;
    columns?: number;
    groutWidth?: number;
    size?: number;
}): TextureSet => {
    const { seed, columns = 10, size = 512, groutWidth = 0.07 } = options;
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [px, py] = [u * columns, v * columns];
            const [column, row] = [Math.floor(px), Math.floor(py)];
            let nearest = Number.POSITIVE_INFINITY;
            let second = Number.POSITIVE_INFINITY;
            let owner: [number, number] = [0, 0];
            for (let dz = -1; dz <= 1; dz++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const j = row + dz;
                    const centreX = column + dx + (((j % 2) + 2) % 2 ? 0.5 : 0);
                    const distance = Math.hypot(px - centreX, (py - j) * 0.866 * 1.1547);
                    if (distance < nearest) {
                        second = nearest;
                        nearest = distance;
                        owner = [column + dx, j];
                    } else if (distance < second) second = distance;
                }
            }
            const gap = (second - nearest) * 0.5;
            if (gap < groutWidth * 0.5) {
                lay(texel, options.grout, 0.85);
                return;
            }
            const unit = hashUnit(
                seed,
                ((owner[0] % columns) + columns) % columns,
                ((owner[1] % columns) + columns) % columns,
            );
            glaze(
                texel,
                pickFrom(options.swatches, unit),
                smoothstep(groutWidth * 0.5, groutWidth * 0.5 + 0.08, gap),
                noise.fractal(u, v, 5, 3),
                [0.08, 0.26],
            );
        })
        .toTextureSet(2.6);
};

/** Salt bricks: pale rose and white blocks, slightly clouded within, the mortar the same salt. */
export const saltBrickTexture = (options: { seed: number; size?: number }): TextureSet => {
    const { seed, size = 512 } = options;
    const noise = new PeriodicNoise(seed);
    const tones: Rgb[] = [
        [0.96, 0.82, 0.74],
        [0.93, 0.7, 0.62],
        [0.98, 0.9, 0.84],
        [0.88, 0.6, 0.52],
    ];
    const [columns, rows] = [4, 8];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const row = Math.floor(v * rows);
            const px = u * columns + (row % 2 ? 0.5 : 0);
            const column = Math.floor(px);
            const [lx, ly] = [px - column, v * rows - row];
            const edge = Math.min(lx, 1 - lx, ly * 0.5, (1 - ly) * 0.5) * 2;
            const unit = hashUnit(seed, column % columns, row);
            const cloud = noise.fractal(u, v, 5, 4);
            const grain = noise.sample(u, v, 180);
            const color = mixRgb(tones[Math.floor(unit * tones.length) % tones.length], [1, 0.97, 0.94], cloud * 0.5);
            writeRgb(texel.color, color, 0.9 + grain * 0.14);
            texel.relief = smoothstep(0.02, 0.12, edge) * 0.7 + grain * 0.2;
            texel.roughness = 0.5 + grain * 0.3;
        })
        .toTextureSet(2.2);
};
