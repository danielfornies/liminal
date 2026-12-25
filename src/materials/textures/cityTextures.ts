import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, scaleRgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

export type CobbleOptions = {
    seed: number;
    color: Rgb;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    stones?: number;
    wetness?: number;
    moss?: number;
};

/**
 * Granite setts as a street is paved with them: rounded stones of slightly different greys, crowded
 * together with dark joints, slick where the rain lies. Tiles.
 */
export const cobbleTexture = (options: CobbleOptions, size = 512): TextureSet => {
    const count = options.stones ?? 9;
    const noise = new PeriodicNoise(options.seed);
    const wetness = options.wetness ?? 0.5;
    const moss: Rgb = [0.16, 0.22, 0.1];
    const point = (column: number, row: number): [number, number] => {
        const c = ((column % count) + count) % count;
        const r = ((row % count) + count) % count;
        return [
            column + 0.2 + hashUnit(options.seed, 'x', c, r) * 0.6,
            row + 0.2 + hashUnit(options.seed, 'z', c, r) * 0.6,
        ];
    };
    const canvas = new TexelCanvas(size);
    const granite = scatteredPhoto({ seed: options.seed, meters: options.meters, photo: 'rock', patch: 0.6, canvas });
    canvas.paint((texel, { u, v }) => {
        const [x, y] = [u * count, v * count];
        let nearest = 9;
        let second = 9;
        let owner = 0;
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                const [px, py] = point(Math.floor(x) + dx, Math.floor(y) + dz);
                const distance = Math.hypot(px - x, py - y);
                if (distance < nearest) {
                    second = nearest;
                    nearest = distance;
                    const c = (((Math.floor(x) + dx) % count) + count) % count;
                    const r = (((Math.floor(y) + dz) % count) + count) % count;
                    owner = hashUnit(options.seed, 'tone', c, r);
                } else if (distance < second) second = distance;
            }
        }
        const edge = second - nearest;
        const dome = smoothstep(0, 0.28, edge);
        const tone = 0.8 + owner * 0.4 + (noise.fractal(u, v, 24, 2) - 0.5) * 0.15;
        const stone = scaleRgb(mixRgb(options.color, [0.5, 0.48, 0.45], owner * 0.25), tone);
        const joint = mixRgb(scaleRgb(options.color, 0.3), moss, (options.moss ?? 0) * noise.fractal(u, v, 6, 3));
        writeRgb(texel.color, mixRgb(joint, stone, dome));
        texel.relief = dome * 0.9 + owner * 0.1;
        texel.roughness = clamp(0.85 - wetness * 0.6 * dome, 0.1, 1);
        overlayPhoto(texel, granite, u, v, dome * 0.8);
    });
    return canvas.toTextureSet(2.2);
};

export type HerringboneOptions = { seed: number; colors: Rgb[]; joint: Rgb };

/** Half-bricks across a herringbone texture: a multiple of four, or it would not tile. */
const lattice = 24;

/** Brick pavers laid in herringbone: each twice as long as it is wide, its end against the side of the next. Tiles. */
export const herringboneTexture = (options: HerringboneOptions, size = 512): TextureSet => {
    const noise = new PeriodicNoise(options.seed);
    const wrapped = (cell: number): number => ((cell % lattice) + lattice) % lattice;
    const canvas = new TexelCanvas(size).paint((texel, { u, v }) => {
        const [x, y] = [u * lattice, v * lattice];
        const [column, row] = [Math.floor(x), Math.floor(y)];
        // Four cells along any row are the two halves of a brick lying across, then a half each of two standing up.
        const part = (((column - row) % 4) + 4) % 4;
        const lying = part < 2;
        const first: Vec2 = lying ? [column - part, row] : [column, row - (part === 2 ? 1 : 0)];
        const [alongX, alongY] = [x - first[0], y - first[1]];
        const [length, width] = lying ? [alongX, alongY] : [alongY, alongX];
        const edge = Math.min(length, 2 - length, width, 1 - width);
        const tone = hashUnit(options.seed, 'paver', wrapped(first[0]), wrapped(first[1]));
        const base = options.colors[Math.floor(tone * options.colors.length) % options.colors.length];
        const dome = smoothstep(0.03, 0.14, edge);
        const dirt = noise.fractal(u, v, 10, 3);
        writeRgb(texel.color, mixRgb(options.joint, scaleRgb(base, 0.85 + dirt * 0.3), dome));
        texel.relief = dome;
        texel.roughness = 0.88 - dome * 0.1;
    });
    return canvas.toTextureSet(1.4);
};

export type CorrugatedOptions = { seed: number; color: Rgb; rust?: number; ridges?: number; vertical?: boolean };

/** Corrugated sheet: shallow ridges, scratched, and bleeding rust from its fixings and lower edge. Tiles. */
export const corrugatedTexture = (options: CorrugatedOptions, size = 512): TextureSet => {
    const ridges = options.ridges ?? 16;
    const noise = new PeriodicNoise(options.seed);
    const canvas = new TexelCanvas(size).paint((texel, { u, v }) => {
        const phase = (options.vertical ? v : u) * ridges * Math.PI * 2;
        const wave = Math.sin(phase) * 0.5 + 0.5;
        const rust = smoothstep(0.55 - (options.rust ?? 0.4) * 0.4, 0.85, noise.fractal(u, v, 4, 4, 2));
        const scratch = noise.sample(u, v, 3, 96) * 0.08;
        const sheet = scaleRgb(options.color, 0.8 + wave * 0.35 + scratch);
        writeRgb(texel.color, mixRgb(sheet, [0.42, 0.2, 0.1], rust * 0.85));
        texel.relief = wave;
        texel.roughness = 0.45 + rust * 0.45;
    });
    return canvas.toTextureSet(3);
};

export type TerrazzoOptions = { seed: number; base: Rgb; chips: Rgb[]; density?: number; scale?: number };

/** Terrazzo: chips of marble and glass pressed into a ground of pale cement, polished flat. Tiles. */
export const terrazzoTexture = (options: TerrazzoOptions, size = 512): TextureSet => {
    const grid = options.scale ?? 28;
    const density = options.density ?? 0.45;
    const noise = new PeriodicNoise(options.seed);
    const canvas = new TexelCanvas(size).paint((texel, { u, v }) => {
        const [x, y] = [u * grid, v * grid];
        const cx = Math.floor(x);
        const cy = Math.floor(y);
        let chip = -1;
        let strength = 0;
        for (let dz = -1; dz <= 0; dz++) {
            for (let dx = -1; dx <= 0; dx++) {
                const column = (((cx + dx) % grid) + grid) % grid;
                const row = (((cy + dz) % grid) + grid) % grid;
                if (hashUnit(options.seed, 'has', column, row) > density) continue;

                const px = cx + dx + hashUnit(options.seed, 'x', column, row);
                const py = cy + dz + hashUnit(options.seed, 'y', column, row);
                const radius = 0.25 + hashUnit(options.seed, 'r', column, row) * 0.5;
                const inside = 1 - Math.hypot(px - x, (py - y) * 1.3) / radius;
                if (inside > strength) {
                    strength = inside;
                    chip = Math.floor(hashUnit(options.seed, 'c', column, row) * options.chips.length);
                }
            }
        }
        const ground = scaleRgb(options.base, 0.92 + noise.fractal(u, v, 12, 3) * 0.16);
        const edge = smoothstep(0, 0.12, strength);
        writeRgb(texel.color, chip < 0 ? ground : mixRgb(ground, options.chips[chip], edge));
        texel.relief = edge * 0.3;
        texel.roughness = 0.3 + (1 - edge) * 0.2;
    });
    return canvas.toTextureSet(0.8);
};

export type StreakedOptions = { seed: number; color: Rgb; stain: Rgb; amount?: number; joints?: number };

/**
 * Cast concrete with the rain's long dark streaks running down it from every ledge, and panel joints.
 * Tiles.
 */
export const streakedConcreteTexture = (options: StreakedOptions, size = 512): TextureSet => {
    const noise = new PeriodicNoise(options.seed);
    const joints = options.joints ?? 2;
    const canvas = new TexelCanvas(size).paint((texel, { u, v }) => {
        const streak = noise.fractal(u, v, 28, 3, 2);
        const run = smoothstep(0.5, 0.9, streak) * (0.4 + v * 0.6) * (options.amount ?? 0.7);
        const grain = noise.fractal(u, v, 40, 2);
        const joint = Math.max(
            smoothstep(0.012, 0, Math.abs(((u * joints) % 1) - 0.5) - 0.49),
            smoothstep(0.012, 0, Math.abs(((v * joints) % 1) - 0.5) - 0.49),
        );
        const concrete = scaleRgb(options.color, 0.9 + grain * 0.2);
        writeRgb(texel.color, scaleRgb(mixRgb(concrete, options.stain, run), 1 - joint * 0.4));
        texel.relief = 1 - joint;
        texel.roughness = 0.9;
    });
    return canvas.toTextureSet(1);
};

export type LinoleumOptions = { seed: number; colors: [Rgb, Rgb]; squares?: number; wear?: number };

/** Chequered lino or vinyl, scuffed where feet go and gone pale along the squares' edges. Tiles. */
export const linoleumTexture = (options: LinoleumOptions, size = 512): TextureSet => {
    const squares = options.squares ?? 8;
    const noise = new PeriodicNoise(options.seed);
    const canvas = new TexelCanvas(size).paint((texel, { u, v }) => {
        const [x, y] = [u * squares, v * squares];
        const dark = (Math.floor(x) + Math.floor(y)) % 2;
        const edge = Math.min(x - Math.floor(x), 1 - (x - Math.floor(x)), y - Math.floor(y), 1 - (y - Math.floor(y)));
        const scuff = noise.fractal(u, v, 9, 4);
        const worn = smoothstep(0.45, 0.8, scuff) * (options.wear ?? 0.6);
        const base = options.colors[dark];
        const seam = smoothstep(0.03, 0, edge);
        writeRgb(texel.color, scaleRgb(mixRgb(base, [0.75, 0.72, 0.65], worn * 0.4), 1 - seam * 0.35));
        texel.relief = 1 - seam;
        texel.roughness = 0.35 + worn * 0.5;
    });
    return canvas.toTextureSet(0.6);
};
