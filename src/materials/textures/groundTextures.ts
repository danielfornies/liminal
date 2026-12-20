import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

type GroundOptions = { seed: number; color: Rgb; size?: number };

/**
 * Worn asphalt: aggregate speckle, tar seams and, with `wetness`, standing puddles that turn glossy and
 * dark so they mirror neon. `wetness` from 0 (dry) to 1 (flooded).
 */
export const asphaltTexture = ({ seed, color, size = 1024, wetness = 0 }: GroundOptions & { wetness?: number }) => {
    const noise = new PeriodicNoise(seed);
    const tar: Rgb = [0.05, 0.05, 0.055];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const grain = hashUnit(seed, x, y);
            const stone = grain > 0.93 ? 1.35 : grain < 0.08 ? 0.7 : 1;
            const patch = noise.fractal(u, v, 3, 4);
            const crackField = Math.abs(noise.fractal(u, v, 6, 3, 6) - 0.5);
            const crack = smoothstep(0.012, 0.003, crackField);
            const puddle = smoothstep(0.62 - wetness * 0.2, 0.68 - wetness * 0.2, noise.fractal(u, v, 2, 4));
            const base = mixRgb(color, tar, crack * 0.8 + (patch - 0.5) * 0.3);
            writeRgb(texel.color, base, stone * (1 - puddle * 0.45) * (0.92 + patch * 0.16));
            texel.relief = puddle > 0.5 ? 0.3 : grain * 0.5 + (1 - crack) * 0.4 + patch * 0.1;
            texel.roughness = Math.max(0.04, (0.86 - wetness * 0.35) * (1 - puddle) + puddle * 0.03);
        })
        .toTextureSet(1.6);
};

/** Wind-rippled sand with scattered darker grains. */
export const sandTexture = ({ seed, color, size = 512 }: GroundOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const warp = noise.fractal(u, v, 3, 3) * 2.2;
            const ripple = 0.5 + 0.5 * Math.sin((v * 22 + u * 4 + warp) * Math.PI * 2);
            const grain = hashUnit(seed, x, y);
            const tone = noise.fractal(u, v, 4, 4);
            writeRgb(texel.color, color, 0.9 + tone * 0.16 + ripple * 0.05 + (grain - 0.5) * 0.08);
            texel.relief = ripple * 0.7 + grain * 0.3;
            texel.roughness = 0.92;
        })
        .toTextureSet(1.4);
};

/** Patchy urban grass: blades of several greens and straw, with bare earth showing through. */
export const grassTexture = ({ seed, color, size = 512, dryness = 0.3 }: GroundOptions & { dryness?: number }) => {
    const noise = new PeriodicNoise(seed);
    const straw: Rgb = [0.55, 0.5, 0.3];
    const earth: Rgb = [0.3, 0.25, 0.18];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const blade = hashUnit(seed, x, Math.floor(y / 3));
            const dry = smoothstep(0.5 - dryness * 0.3, 0.75, noise.fractal(u, v, 3, 4));
            const bare = smoothstep(0.7, 0.82, noise.fractal(u, v, 4, 3) + dry * 0.1);
            const tint = mixRgb(mixRgb(color, straw, dry), earth, bare * 0.85);
            writeRgb(texel.color, tint, 0.7 + blade * 0.5);
            texel.relief = blade * (1 - bare * 0.7);
            texel.roughness = 0.95;
        })
        .toTextureSet(2);
};

/** Packed earth and gravel. */
export const gravelTexture = ({ seed, color, size = 512 }: GroundOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const pebbles = noise.sample(u, v, 96);
            const pebble = smoothstep(0.55, 0.7, pebbles);
            const tone = noise.fractal(u, v, 4, 4);
            writeRgb(texel.color, color, 0.8 + tone * 0.25 + pebble * 0.25);
            texel.relief = pebble * 0.8 + tone * 0.2;
            texel.roughness = 0.9;
        })
        .toTextureSet(2.5);
};

/**
 * A forest floor: matted leaf litter in browns and olives, dark earth showing between the leaves, and
 * moss creeping over it in soft patches.
 */
export const leafLitterTexture = ({ seed, color, size = 512 }: GroundOptions) => {
    const noise = new PeriodicNoise(seed);
    const moss: Rgb = [0.15, 0.2, 0.09];
    const earth: Rgb = [0.08, 0.065, 0.045];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const leaves = noise.sample(u, v, 40);
            const fine = noise.sample(u, v, 120);
            const leaf = smoothstep(0.42, 0.6, leaves);
            const tone = hashUnit(seed, Math.floor(leaves * 24), Math.floor(fine * 5));
            const mossy = smoothstep(0.56, 0.72, noise.fractal(u, v, 3, 4));
            const gap = smoothstep(0.36, 0.24, leaves) * 0.75;
            const base = mixRgb(mixRgb(color, earth, gap), moss, mossy * 0.8);
            writeRgb(texel.color, base, 0.72 + tone * 0.45 + (hashUnit(seed, x, y) - 0.5) * 0.1);
            texel.relief = leaf * 0.6 + fine * 0.3 + mossy * 0.1;
            texel.roughness = 0.92 - mossy * 0.1;
        })
        .toTextureSet(1.8);
};

/**
 * A ground's own surface torn into ragged patches, for laying over the ground beside it where the two run
 * into each other: `coverage` of it kept, in patches about a sixth of a repeat across, the rest clear.
 */
export const fringeTexture = (ground: TextureSet, seed: number, coverage = 0.4): TextureSet => {
    const { columns, rows, pixels } = ground.map;
    const noise = new PeriodicNoise(seed);
    const patches = Float32Array.from({ length: columns * rows }, (_, index) =>
        noise.fractal(((index % columns) + 0.5) / columns, (Math.floor(index / columns) + 0.5) / rows, 6, 4),
    );
    const threshold = Float32Array.from(patches).sort()[Math.floor((1 - coverage) * patches.length)];
    // A soft rim a few texels wide, so the patches' edges are smoothed rather than stepped.
    patches.forEach((patch, index) => {
        pixels[index * 4 + 3] = Math.round(255 * clamp((patch - threshold) / 0.04 + 0.5, 0, 1));
    });
    return ground;
};
