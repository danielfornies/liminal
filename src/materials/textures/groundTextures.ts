import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import type { PhotoName } from './photoCatalog';
import { overlayPhoto, paintPhoto, type ScatterOptions, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

type GroundOptions = { seed: number; color: Rgb; size?: number };

/**
 * Worn asphalt from a photograph of the real thing, with tar seams and, with `wetness`, standing puddles that turn glossy and
 * dark so they mirror neon. `wetness` from 0 (dry) to 1 (flooded).
 */
export const asphaltTexture = ({
    seed,
    color,
    meters,
    size = 1024,
    wetness = 0,
}: GroundOptions & { meters: Vec2; wetness?: number }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const asphalt = scatteredPhoto({ seed, meters, photo: 'asphalt', canvas });
    const tar: Rgb = [0.05, 0.05, 0.055];
    return canvas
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
            overlayPhoto(texel, asphalt, u, v, 1 - puddle * 0.8);
        })
        .toTextureSet(1.6);
};

/**
 * Ground from a photograph of the real thing, toned to `color` and laid in patches (see {@link scatteredPhoto}).
 */
export const photoGroundTexture = ({
    seed,
    color,
    meters,
    ground,
    patch,
    roughness = 0.9,
    contrast = 1,
    turned,
    size = 1024,
}: GroundOptions &
    Omit<ScatterOptions, 'photo' | 'canvas'> & {
        ground: PhotoName;
        roughness?: number;
        contrast?: number;
    }) => {
    const canvas = new TexelCanvas(size);
    const scattered = scatteredPhoto({ seed, meters, photo: ground, patch, turned, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            paintPhoto(texel, scattered.photo, scattered.at(u, v), { color, roughness, contrast });
            texel.relief = 0.5;
        })
        .toTextureSet(1);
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
