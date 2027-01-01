import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, tiledPhoto } from './surfacePhotos';
import { weaveContrast } from './surfaceTextures';
import { TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/**
 * Floors, walls and ceilings of the offices in their other finishes: lino, carpet tiles that never quite
 * matched, parquet, painted block, fabric panels, panelling, slatted ceilings.
 */

/** Sheet linoleum: marbled flecks in two tones, welded seams every metre, scuffs where people turn. */
export const linoleumTexture = (seed: number, ground: Rgb, fleck: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const marble = noise.fractal(u, v, 13, 4);
            const streak = noise.sample(u, v, 24, 3);
            const speck = hashUnit(seed, x >> 1, y >> 1) < 0.08 ? 1 : 0;
            const seam = Math.min(u % 0.5, 0.5 - (u % 0.5)) < 0.004 || Math.min(v % 0.5, 0.5 - (v % 0.5)) < 0.004;
            const tone = mixRgb(ground, fleck, smoothstep(0.35, 0.75, marble) * 0.28 + speck * 0.35 + streak * 0.1);
            writeRgb(texel.color, tone, seam ? 0.78 : 1);
            texel.relief = seam ? 0 : 0.5 + marble * 0.1;
            texel.roughness = 0.42;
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
export const fabricPanelTexture = ({
    seed,
    color,
    meters,
    size = 768,
}: TextureOptions & { meters: Vec2 }): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const threads = tiledPhoto({ meters, photo: 'hessian', canvas });
    return canvas
        .paint((texel, { u, v }) => {
            const [lu, lv] = [(u * 2) % 1, (v * 2) % 1];
            const seam = Math.min(lu, 1 - lu, lv, 1 - lv) < 0.014;
            const sun = noise.fractal(u, v, 2, 3);
            writeRgb(texel.color, color, (seam ? 0.6 : 0.95) * (0.94 + sun * 0.1));
            texel.relief = seam ? 0 : 0.6;
            texel.roughness = 1;
            if (!seam) overlayPhoto(texel, threads, u, v, weaveContrast);
        })
        .toTextureSet(1.4);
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

/**
 * Steel filing drawers from edge to edge, four across and six up a repeat: each a pressed front in a dark gap, a card in a
 * holder with something typed on it, a pull under the card, chipped and rubbed where hands have been.
 */
export const drawerWallTexture = (seed: number, size = 1024): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const [across, up] = [4, 6];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, row] = [Math.floor(u * across), Math.floor(v * up)];
            const [x, y] = [u * across - column, v * up - row];
            const edge = Math.min(x * 1.5, (1 - x) * 1.5, y, 1 - y);
            const shade = 0.9 + hashUnit(seed, column, row, 1) * 0.16 + (noise.fractal(u, v, 12, 3) - 0.5) * 0.16;
            texel.roughness = 0.45;
            if (edge < 0.025) {
                writeRgb(texel.color, [0.05, 0.055, 0.05], 1);
                texel.relief = 0;
                return;
            }
            const isHolder = Math.abs(x - 0.5) < 0.17 && Math.abs(y - 0.34) < 0.12;
            const isCard = Math.abs(x - 0.5) < 0.15 && Math.abs(y - 0.34) < 0.09;
            const isTyped =
                isCard &&
                Math.abs(x - 0.5) < 0.05 + hashUnit(seed, column, row, 2) * 0.07 &&
                Math.abs(y - 0.33) < 0.02 &&
                hashUnit(seed, Math.floor(x * 70), column + row * 9, 3) > 0.3;
            const isPull = Math.abs(x - 0.5) < 0.15 && Math.abs(y - 0.62) < 0.045;
            const isUnderPull = Math.abs(x - 0.5) < 0.15 && y > 0.665 && y < 0.72;
            const rubbed = noise.fractal(u, v, 40, 2) > 0.7 - 0.12 * Number(Math.abs(y - 0.62) < 0.16);
            if (isTyped) writeRgb(texel.color, [0.16, 0.15, 0.14], 1);
            else if (isCard) writeRgb(texel.color, [0.82, 0.77, 0.62], shade);
            else if (isHolder || isPull) writeRgb(texel.color, [0.62, 0.6, 0.55], shade);
            else writeRgb(texel.color, [0.33, 0.38, 0.33], shade * (isUnderPull ? 0.45 : rubbed ? 1.16 : 1));
            texel.relief = isPull ? 1 : isHolder && !isCard ? 0.8 : edge < 0.05 ? 0.4 : 0.6;
        })
        .toTextureSet(1.6);
};

/** What stands on the shelves of a machine, a shelf of each. */
const canPaints: readonly Rgb[] = [
    [0.75, 0.12, 0.08],
    [0.1, 0.32, 0.62],
    [0.85, 0.62, 0.1],
    [0.12, 0.45, 0.24],
    [0.75, 0.12, 0.08],
];

/** What the front of a vending machine gives off at `x`, `y` across it and down it, from 0 to 1. */
const vendingGlow = (x: number, y: number): Rgb => {
    const dark: Rgb = [0.012, 0.014, 0.018];
    if (x < 0.025 || x > 0.975 || y < 0.012 || y > 0.985) return dark;
    if (y < 0.105) return Math.abs(y - 0.058) < 0.008 ? [0.95, 0.9, 0.85] : [0.62, 0.05, 0.035];
    const [shelfAt, canAt] = [((y - 0.13) / 0.66) * canPaints.length, ((x - 0.06) / 0.58) * 6];
    if (x > 0.06 && x < 0.64 && y > 0.13 && y < 0.79) {
        const [down, over] = [shelfAt % 1, canAt % 1];
        if (down > 0.88) return Math.abs(over - 0.5) < 0.2 ? [0.9, 0.88, 0.75] : [0.1, 0.1, 0.11];
        const isCan = down > 0.26 && Math.abs(over - 0.5) < 0.36;
        if (!isCan) return [0.5, 0.56, 0.6];
        const round = Math.sqrt(1 - ((over - 0.5) / 0.37) ** 2);
        const paint = down > 0.47 && down < 0.62 ? ([0.8, 0.8, 0.78] as const) : canPaints[Math.floor(shelfAt)];
        return paint.map((value) => value * (0.25 + round * 0.65)) as Rgb;
    }
    if (x > 0.72 && x < 0.9 && y > 0.3 && y < 0.335) return [0.2, 0.9, 0.4];
    const [keyX, keyY] = [((x - 0.72) / 0.18) * 3, ((y - 0.37) / 0.12) * 4];
    if (x > 0.72 && x < 0.9 && y > 0.37 && y < 0.49)
        return keyX % 1 > 0.2 && keyY % 1 > 0.25 ? [0.42, 0.42, 0.4] : dark;
    if (x > 0.1 && x < 0.6 && y > 0.85 && y < 0.94) return [0.03, 0.032, 0.036];
    return [0.055, 0.06, 0.07];
};

/** The front of a vending machine lit from inside: a red band, five shelves of cans, a keypad, a flap. */
export const vendingFrontTexture = (size = 512): TextureSet => ({
    map: new TexelCanvas(size).paint((texel, { u, v }) => writeRgb(texel.color, vendingGlow(u, 1 - v))).colorImage(),
});
