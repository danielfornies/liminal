import { clamp, smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

export type MarbleOptions = {
    seed: number;
    base: Rgb;
    vein: Rgb;
    /** A second stone for checkerboard floors. */
    alternate?: Rgb;
    /** Slabs per repeat along each side; 0 for one seamless slab. */
    slabs?: number;
    size?: number;
};

/** Polished marble with warped veins, optionally laid as a checkerboard of slabs. */
export const marbleTexture = ({ seed, base, vein, alternate, slabs = 0, size = 1024 }: MarbleOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const slabU = slabs ? u * slabs : 0;
            const slabV = slabs ? v * slabs : 0;
            const parity = slabs ? (Math.floor(slabU) + Math.floor(slabV)) % 2 : 0;
            const stone = parity && alternate ? alternate : base;
            const warp = noise.fractal(u, v, 3, 5) * 5 + (parity ? 2.3 : 0);
            const veinLine = Math.abs(Math.sin((u * 2 + v * 3 + warp) * Math.PI));
            const veinStrength = smoothstep(0.08, 0, veinLine) * (0.4 + noise.fractal(u, v, 6, 3) * 0.6);
            const cloud = noise.fractal(u, v, 4, 4);
            const seam = slabs
                ? Math.min(slabU % 1, 1 - (slabU % 1), slabV % 1, 1 - (slabV % 1)) < 0.004 * slabs
                : false;
            writeRgb(texel.color, mixRgb(stone, vein, veinStrength), seam ? 0.6 : 0.94 + cloud * 0.1);
            texel.relief = seam ? 0 : 0.8;
            texel.roughness = seam ? 0.6 : 0.04 + cloud * 0.06;
        })
        .toTextureSet(1.2);
};

/** Concrete cast against timber boards: horizontal planks, their grain and tie holes, its pores from a photograph. */
export const boardFormedConcreteTexture = ({
    seed,
    color,
    meters,
    boards = 6,
    size = 512,
}: {
    seed: number;
    color: Rgb;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    boards?: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const concrete = scatteredPhoto({ seed, meters, photo: 'concrete', patch: 1.4, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            const board = Math.floor(v * boards);
            const local = (v * boards) % 1;
            const shade = (hash(seed, board) % 1000) / 1000;
            const grain = noise.fractal(u, v, 2, 3, 48) * 0.6 + noise.sample(u, v, 128) * 0.4;
            const joint = smoothstep(0.03, 0, Math.min(local, 1 - local));
            const holeU = (u * 4 + (board % 2) * 0.5) % 1;
            const hole = Math.hypot((holeU - 0.5) * 4, (local - 0.5) * boards * 0.3) < 0.12 && board % 2 === 0;
            writeRgb(texel.color, color, (0.9 + shade * 0.1 + grain * 0.08 - joint * 0.12) * (hole ? 0.45 : 1));
            texel.relief = hole ? 0 : 0.6 + grain * 0.3 - joint * 0.3;
            texel.roughness = 0.88;
            overlayPhoto(texel, concrete, u, v);
        })
        .toTextureSet(2);
};

/** Terrazzo: stone chips in a cement matrix, ground smooth. */
export const terrazzoTexture = ({
    seed,
    matrix,
    chips,
    size = 512,
}: {
    seed: number;
    matrix: Rgb;
    chips: Rgb[];
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const cell = noise.sample(u, v, 64);
            const chipUnit = hashUnit(seed, Math.floor(cell * 40));
            const isChip = noise.sample(u, v, 48) > 0.62;
            const color = isChip ? chips[Math.floor(chipUnit * chips.length)] : matrix;
            writeRgb(texel.color, color, 0.92 + noise.sample(u, v, 256) * 0.12);
            texel.relief = 0.5;
            texel.roughness = isChip ? 0.12 : 0.25;
        })
        .toTextureSet(0.5);
};

export type StrataOptions = {
    seed: number;
    color: Rgb;
    /** The tone the beds shift towards, layer by layer: iron red in sandstone, soot in a cave. */
    band: Rgb;
    /** Beds per repeat, top to bottom. */
    beds?: number;
    /** How wet the rock is, from 0 (dry and dusty) to 1 (running with water): darker and glossier. */
    wetness?: number;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    size?: number;
};

/**
 * Bedded rock: layers of sediment laid one on another, thick and thin, each its own tone and slanted the way the wind laid it,
 * a seam open here and there between two of them and dark stains run down over all, as on a cliff in the desert.
 */
export const strataTexture = ({
    seed,
    color,
    band,
    beds = 7,
    wetness = 0,
    meters,
    size = 512,
}: StrataOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const rock = scatteredPhoto({ seed, meters, photo: 'rock', patch: 1.4, canvas });
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const waver = (noise.fractal(u, v, 2, 3) - 0.5) * 0.35 + (noise.sample(u, v, 6, 3) - 0.5) * 0.06;
            // Thick beds and thin ones: no two floods or dunes left the same.
            const swell = 0.06 * Math.sin((2 * v + hashUnit(seed, 1)) * Math.PI * 2);
            const depth = (v + swell + waver / beds) * beds;
            const bed = Math.floor(depth);
            const local = depth - bed;
            const own = ((bed % beds) + beds) % beds;
            const tone = hashUnit(seed, own);
            // A seam shows for a stretch between some beds and closes again.
            const parted = hashUnit(seed, own, 2) * smoothstep(0.38, 0.62, noise.fractal(u, v, 4, 2));
            const seam = smoothstep(0.07, 0, Math.min(local, 1 - local)) * parted;
            // The slant the wind laid each bed's sand at, one way and then the other.
            const slant = (hashUnit(seed, own, 3) < 0.5 ? -1 : 1) * (1 + Math.floor(hashUnit(seed, own, 4) * 2));
            const laid = 0.5 + 0.5 * Math.sin((local * 6 + u * slant * 3 + waver * 4) * Math.PI * 2);
            const varnish = smoothstep(0.56, 0.8, noise.fractal(u, v, 18, 2, 2)) * noise.sample(u, v, 3, 1);
            const grain = noise.sample(u, v, 160);
            const weather = noise.fractal(u, v, 3, 4);
            const damp = smoothstep(0.45, 0.75, noise.fractal(u, v, 2, 3, 1)) * wetness;
            const base = mixRgb(color, band, clamp(tone * 0.7 + (weather - 0.5) * 0.3 + varnish * 0.6, 0, 1));
            const shade =
                (0.84 + grain * 0.12 + weather * 0.14 - seam * 0.34 - laid * 0.06 - varnish * 0.22) * (1 - damp * 0.35);
            writeRgb(texel.color, base, shade + (hashUnit(seed, x, y) - 0.5) * 0.04);
            texel.relief = 0.55 + (tone - 0.5) * 0.3 - seam * 0.5 + laid * 0.06 + grain * 0.15;
            texel.roughness = Math.max(0.25, 0.9 - wetness * 0.35 - damp * 0.3 - varnish * 0.2);
            overlayPhoto(texel, rock, u, v, 0.8);
        })
        .toTextureSet(2.2);
};
