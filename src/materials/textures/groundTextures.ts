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
 * Thick wet mud from a photograph of it, toned to `color`: churned into folds and lumps, with slurry standing
 * dark and smooth in the hollows between them. `slurry` is about the share of it that lies under that. It looks wet by
 * how dark it is and stays matt, since a gloss on bumps this fine breaks up into glitter.
 */
export const wetMudTexture = ({
    seed,
    color,
    meters,
    slurry,
    size = 1024,
}: GroundOptions & { meters: Vec2; slurry: number }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const mud = scatteredPhoto({ seed, meters, photo: 'mud', patch: 1.2, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            // Folds where it was dragged and closed over again, bent by a slower noise so none runs straight.
            const bend = (noise.fractal(u, v, 3, 3) - 0.5) * 0.35;
            const fold = 1 - Math.abs(noise.fractal(u + bend, v - bend, 9, 3) - 0.5) * 2;
            const lump = noise.fractal(u, v, 5, 4);
            const height = lump * 0.7 + fold ** 3 * 0.3;
            const level = 0.36 + slurry * 0.32;
            const drowned = 1 - smoothstep(level - 0.015, level + 0.02, height);
            const damp = 1 - smoothstep(level, level + 0.16, height);
            paintPhoto(texel, mud.photo, mud.at(u, v), { color, roughness: 0.86, contrast: 1 });
            const shade = (0.78 + height * 0.42) * (1 - damp * 0.24) * (1 - drowned * 0.32);
            texel.color = [texel.color[0] * shade, texel.color[1] * shade, texel.color[2] * shade];
            texel.roughness = Math.max(0.7, texel.roughness - damp * 0.08);
            texel.tilt[0] *= 1 - drowned;
            texel.tilt[1] *= 1 - drowned;
            texel.relief = Math.max(height, level) * 9;
        })
        .toTextureSet(1);
};

/**
 * Sand the sea has combed: crooked ripples `crests` to a repeat, running into and out of one another, steep on one
 * side, with coarse dark grit lying between them. `size` is in texels.
 */
export const rippledSandTexture = ({
    seed,
    color,
    meters,
    crests,
    size = 1024,
}: GroundOptions & { meters: Vec2; crests: number }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const sand = scatteredPhoto({ seed, meters, photo: 'sand', canvas });
    return canvas
        .paint((texel, { u, v }) => {
            const warp = (noise.fractal(u, v, 3, 4) - 0.5) * 3.4 + (noise.fractal(u, v, 9, 2) - 0.5) * 0.7;
            const phase = v * crests + warp;
            const t = phase - Math.floor(phase);
            const ripple = t < 0.68 ? smoothstep(0, 0.68, t) : 1 - smoothstep(0.68, 1, t);
            // Where the water eddies the ripples are worn away.
            const kept = smoothstep(0.3, 0.52, noise.fractal(u, v, 4, 3, 4));
            const height = ripple * (0.25 + 0.75 * kept);
            const grit = smoothstep(0.22, 0, height) * kept;
            paintPhoto(texel, sand.photo, sand.at(u, v), { color, roughness: 0.92, contrast: 0.9 });
            const shade = (0.84 + height * 0.24) * (1 - grit * 0.3);
            texel.color = [texel.color[0] * shade, texel.color[1] * shade, texel.color[2] * shade];
            texel.relief = height * 5;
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
