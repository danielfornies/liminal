import { smoothstep } from '../../shared/math';
import { hash } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { type Texel, TexelCanvas, type TextureSet } from './TexelCanvas';

export type TileSwatch = { color: Rgb; weight: number };

export type TileTextureOptions = {
    seed: number;
    /** Texels per side. */
    size?: number;
    columns: number;
    rows?: number;
    swatches: TileSwatch[];
    /** Grout width as a fraction of a tile. */
    groutWidth: number;
    /** Width of the glaze's rounded edge as a fraction of a tile. */
    bevelWidth?: number;
    grout: { color: Rgb; roughness: number };
    roughnessRange: Vec2;
    brightnessJitter?: number;
    /** Dirt in the grout and blotches on the glaze, from 0 to 1. */
    grime?: number;
    staggered?: boolean;
    /** Alternates the swatches in order, as a checkerboard, instead of picking them at random. */
    checker?: boolean;
    normalStrength?: number;
};

type TileCell = { column: number; row: number; edgeDistance: number };

const swatchPicker = (swatches: TileSwatch[]) => {
    const total = swatches.reduce((sum, swatch) => sum + swatch.weight, 0);
    return (unit: number): Rgb => {
        let remaining = unit * total;
        for (const swatch of swatches) {
            remaining -= swatch.weight;
            if (remaining <= 0) return swatch.color;
        }
        return swatches[swatches.length - 1].color;
    };
};

/** Glazed ceramic tiles or mosaic: per-tile colour and gloss, bevelled edges and grimy grout. */
export const tileTexture = (options: TileTextureOptions): TextureSet => {
    const size = options.size ?? 1024;
    const rows = options.rows ?? options.columns;
    const tileWidth = size / options.columns;
    const tileHeight = size / rows;
    const smallestSide = Math.min(tileWidth, tileHeight);
    const groutHalf = options.groutWidth * smallestSide * 0.5;
    const bevel = Math.max(1, (options.bevelWidth ?? 0.08) * smallestSide);
    const grime = options.grime ?? 0.2;
    const jitter = options.brightnessJitter ?? 0.05;
    const noise = new PeriodicNoise(options.seed);
    const pickSwatch = swatchPicker(options.swatches);

    const cellAt = (x: number, y: number): TileCell => {
        const ty = (y + 0.5) / tileHeight;
        const row = Math.floor(ty);
        const tx = (x + 0.5) / tileWidth + (options.staggered && row % 2 ? 0.5 : 0);
        const columnUnwrapped = Math.floor(tx);
        const localX = (tx - columnUnwrapped) * tileWidth;
        const localY = (ty - row) * tileHeight;
        const edgeDistance = Math.min(localX, tileWidth - localX, localY, tileHeight - localY);
        return { column: columnUnwrapped % options.columns, row, edgeDistance };
    };

    const paintGrout = (texel: Texel, blotch: number, speck: number) => {
        writeRgb(texel.color, options.grout.color, 1 - grime * (blotch * 0.9 + speck * 0.3 - 0.35));
        texel.relief = 0;
        texel.roughness = options.grout.roughness;
    };

    const paintGlaze = (texel: Texel, cell: TileCell, blotch: number, speck: number) => {
        const tileHash = hash(options.seed, cell.column, cell.row);
        const pickUnit = (tileHash & 1023) / 1023;
        const brightnessUnit = ((tileHash >>> 10) & 1023) / 1023;
        const glossUnit = ((tileHash >>> 20) & 1023) / 1023;
        const brightness = 1 + (brightnessUnit - 0.5) * 2 * jitter + (speck - 0.5) * 0.03 - grime * 0.08 * blotch;
        const swatch = options.checker
            ? options.swatches[(cell.column + cell.row) % options.swatches.length].color
            : pickSwatch(pickUnit);
        writeRgb(texel.color, swatch, brightness);
        const edge = smoothstep(groutHalf, groutHalf + bevel, cell.edgeDistance);
        texel.relief = 0.35 + 0.65 * edge + (glossUnit - 0.5) * 0.04 + speck * 0.02;
        const [roughMin, roughMax] = options.roughnessRange;
        texel.roughness = roughMin + (roughMax - roughMin) * (glossUnit * 0.5 + blotch * 0.5) + (1 - edge) * 0.15;
    };

    return new TexelCanvas(size)
        .paint((texel, { u, v, fx, fy }) => {
            const cell = cellAt(fx, fy);
            const blotch = noise.fractal(u, v, 4, 3);
            const speck = noise.sample(u, v, 128);
            if (cell.edgeDistance < groutHalf) paintGrout(texel, blotch, speck);
            else paintGlaze(texel, cell, blotch, speck);
        })
        .toTextureSet(options.normalStrength ?? 3);
};
