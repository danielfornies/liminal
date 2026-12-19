import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/**
 * Floors, walls and ceilings of the offices in their other finishes: lino, carpet tiles that never quite
 * matched, parquet, painted block, fabric panels, panelling, slatted ceilings.
 */

/** Sheet linoleum: marbled flecks in two tones, welded seams every metre, scuffs where people turn. */
export const linoleumTexture = (seed: number, ground: Rgb, fleck: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const marble = noise.fractal(u, v, 6, 4);
            const streak = noise.sample(u, v, 24, 3);
            const speck = hashUnit(seed, x >> 1, y >> 1) < 0.08 ? 1 : 0;
            const seam = Math.min(u % 0.5, 0.5 - (u % 0.5)) < 0.004 || Math.min(v % 0.5, 0.5 - (v % 0.5)) < 0.004;
            const scuff = smoothstep(0.62, 0.82, noise.fractal(u, v, 3, 3)) * 0.14;
            const tone = mixRgb(ground, fleck, smoothstep(0.45, 0.7, marble) * 0.6 + speck * 0.35 + streak * 0.1);
            writeRgb(texel.color, tone, (seam ? 0.78 : 1) * (1 - scuff));
            texel.relief = seam ? 0 : 0.5 + marble * 0.1;
            texel.roughness = 0.42 + scuff * 1.5;
        })
        .toTextureSet(0.8);
};

/** Square carpet tiles, each a slightly different batch: one in every few from another dye lot, a few stained. */
export const carpetTilesTexture = (seed: number, base: Rgb, odd: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const tiles = 4;
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const [column, row] = [Math.floor(u * tiles), Math.floor(v * tiles)];
            const pick = hashUnit(seed, column, row);
            const dye = pick < 0.22 ? odd : base;
            const [lu, lv] = [(u * tiles) % 1, (v * tiles) % 1];
            const edge = Math.min(lu, 1 - lu, lv, 1 - lv) < 0.012;
            const fibre = hashUnit(seed, x, y);
            const nap = 0.5 + 0.5 * Math.sin(((column + row) % 2 ? lu : lv) * 40);
            const stain = pick > 0.9 ? smoothstep(0.5, 0.8, noise.fractal(u, v, 5, 3)) * 0.35 : 0;
            writeRgb(
                texel.color,
                dye,
                (0.82 + fibre * 0.2 + nap * 0.06 + (pick - 0.5) * 0.12) * (1 - stain) * (edge ? 0.75 : 1),
            );
            texel.relief = edge ? 0.1 : fibre * 0.6 + 0.2;
            texel.roughness = 0.97;
        })
        .toTextureSet(1.4);
};

/** Parquet in short blocks laid in a herringbone, each block its own tone, a varnish worn at the walking lines. */
export const parquetTexture = (seed: number, color: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const cells = 8;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [cu, cv] = [u * cells, v * cells];
            // Two blocks to a cell, one lying across and one along, and the next cell turned the other way.
            const [column, row] = [Math.floor(cu), Math.floor(cv)];
            const flip = (column + row) % 2;
            const [lu, lv] = [cu % 1, cv % 1];
            const [a, b] = flip ? [lv, lu] : [lu, lv];
            const half = a < 0.5 ? 0 : 1;
            const along = flip ? lu : lv;
            const block = hash(seed, column, row, half);
            const tone = 0.82 + ((block % 100) / 100) * 0.3;
            const gap = Math.min(Math.abs(a - 0.5), a, 1 - a) < 0.018 || b < 0.02 || b > 0.98;
            const grain = 0.5 + 0.5 * Math.sin((along * 9 + noise.sample(u, v, 24) * 3) * Math.PI);
            const wear = smoothstep(0.5, 0.75, noise.fractal(u, v, 2, 3)) * 0.18;
            writeRgb(texel.color, color, (gap ? 0.4 : tone * (0.92 + grain * 0.1)) * (1 - wear * 0.5));
            texel.relief = gap ? 0 : 0.6 + grain * 0.1;
            texel.roughness = 0.4 + wear * 1.8;
        })
        .toTextureSet(1.2);
};

/** Painted cinder block: courses of blocks with sunk joints under thick gloss paint that has run and chipped. */
export const paintedBlockTexture = (seed: number, paint: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const courses = 8;
            const row = Math.floor(v * courses);
            const shift = row % 2 ? 0.25 : 0;
            const [lu, lv] = [((((u + shift) * 4) % 1) + 1) % 1, (v * courses) % 1];
            const joint = lu < 0.03 || lu > 0.97 || lv < 0.06 || lv > 0.94;
            const pit = noise.sample(u, v, 128) > 0.78 ? 0.9 : 1;
            const drip = smoothstep(0.7, 0.9, noise.sample(u, v, 6, 1)) * 0.07;
            const chip = smoothstep(0.78, 0.9, noise.fractal(u, v, 9, 3));
            const bare: Rgb = [0.58, 0.57, 0.54];
            writeRgb(texel.color, mixRgb(paint, bare, chip * 0.8), (joint ? 0.72 : 1) * pit * (1 - drip));
            texel.relief = joint ? 0 : 0.7 * pit;
            texel.roughness = chip > 0.3 ? 0.9 : 0.38;
        })
        .toTextureSet(2.2);
};

/** Wall panels wrapped in coarse fabric with a slim seam round each and a pinned note or two faded on. */
export const fabricPanelTexture = (seed: number, color: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const [lu, lv] = [(u * 2) % 1, (v * 2) % 1];
            const seam = Math.min(lu, 1 - lu, lv, 1 - lv) < 0.014;
            const weave = ((x >> 1) + (y >> 1)) % 2;
            const fuzz = hashUnit(seed, x, y);
            const sun = noise.fractal(u, v, 2, 3);
            writeRgb(texel.color, color, (seam ? 0.6 : 0.88 + weave * 0.06 + fuzz * 0.07) * (0.94 + sun * 0.1));
            texel.relief = seam ? 0 : weave * 0.5 + fuzz * 0.3 + 0.2;
            texel.roughness = 1;
        })
        .toTextureSet(1.4);
};

/** Panelling of tall veneered boards with a groove between them and a rail of darker wood a third up. */
export const woodPanellingTexture = (seed: number, color: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const boards = 6;
            const board = Math.floor(u * boards);
            const local = (u * boards) % 1;
            const groove = local < 0.04 || local > 0.96;
            const rail = Math.abs(v - 0.33) < 0.03 || Math.abs(v - 0.9) < 0.02;
            const tone = 0.86 + hashUnit(seed, board) * 0.22;
            const grain = 0.5 + 0.5 * Math.sin((local * 5 + noise.fractal(u, v, 3, 3, 12) * 4) * Math.PI);
            writeRgb(texel.color, color, (groove ? 0.35 : rail ? 0.8 : tone) * (0.9 + grain * 0.14));
            texel.relief = groove ? 0 : rail ? 1 : 0.55;
            texel.roughness = 0.5 + grain * 0.1;
        })
        .toTextureSet(2);
};

/** A ceiling of timber slats on dark felt: boards a hand wide with the gaps showing black between them. */
export const slatCeilingTexture = (seed: number, color: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const slats = 16;
            const local = (v * slats) % 1;
            const gap = local < 0.28;
            const slat = Math.floor(v * slats);
            const grain = noise.sample(u, v, 6, 64);
            writeRgb(texel.color, color, gap ? 0.08 : 0.86 + hashUnit(seed, slat) * 0.2 + (grain - 0.5) * 0.12);
            texel.relief = gap ? 0 : 0.8;
            texel.roughness = gap ? 1 : 0.55;
        })
        .toTextureSet(2);
};

/** Cork pinboard: pale and dark flecks, a few torn paper corners where notes were taken down. */
export const corkTexture = (seed: number, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const cork: Rgb = [0.62, 0.46, 0.28];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const fleck = hashUnit(seed, x >> 1, y >> 1);
            const mottle = noise.fractal(u, v, 8, 3);
            writeRgb(texel.color, cork, 0.72 + fleck * 0.4 + (mottle - 0.5) * 0.2);
            texel.relief = fleck * 0.8;
            texel.roughness = 0.95;
        })
        .toTextureSet(2);
};

/** Whiteboard and glass-marker ghosts: a glossy white face with the grey smears of what was wiped off it. */
export const whiteboardTexture = (seed: number, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const ghost = smoothstep(0.55, 0.8, noise.fractal(u, v, 7, 4, 4)) * 0.18;
            const line = Math.abs(((v * 6) % 1) - 0.5) < 0.012 ? 0.1 : 0;
            writeRgb(texel.color, [0.94, 0.95, 0.94], 1 - ghost - line);
            texel.relief = 0.4;
            texel.roughness = 0.2 + ghost * 2;
        })
        .toTextureSet(0.4);
};
