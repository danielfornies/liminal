import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import type { PhotoName } from './photoCatalog';
import { paintPhoto, photo, photoTexel } from './surfacePhotos';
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

/** Urban grass: blades of several greens, with bare earth showing through. Dry patches are the material's `patches`. */
export const grassTexture = ({ seed, color, size = 512 }: GroundOptions) => {
    const noise = new PeriodicNoise(seed);
    const earth: Rgb = [0.3, 0.25, 0.18];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const blade = hashUnit(seed, x, Math.floor(y / 3));
            const bare = smoothstep(0.7, 0.82, noise.fractal(u, v, 4, 3));
            const tint = mixRgb(color, earth, bare * 0.85);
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
 * Ground from a photograph of the real thing, toned to `color`: the photograph laid in patches about `patch`
 * metres across, each turned and shifted its own way and blended into the next, so its own repeat never shows
 * across the `meters` the texture covers.
 */
export const photoGroundTexture = ({
    seed,
    color,
    meters,
    ground,
    patch = 0.8,
    roughness = 0.9,
    contrast = 1,
    size = 1024,
}: GroundOptions & {
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    ground: PhotoName;
    patch?: number;
    roughness?: number;
    contrast?: number;
}) => {
    const surface = photo(ground);
    const [across, down] = meters.map((length) => Math.max(1, Math.round(length / patch)));
    const sample = photoTexel();
    const blended = photoTexel();
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [x, y] = [u * meters[0], v * meters[1]];
            const [column, row] = [Math.floor(u * across), Math.floor(v * down)];
            let total = 0;
            blended.color.fill(0);
            blended.tilt.fill(0);
            blended.roughness = 0;
            blended.occlusion = 0;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const cell = [(column + dx + across) % across, (row + dy + down) % down] as const;
                    const centreX = ((column + dx + 0.2 + hashUnit(seed, ...cell, 1) * 0.6) * meters[0]) / across;
                    const centreY = ((row + dy + 0.2 + hashUnit(seed, ...cell, 2) * 0.6) * meters[1]) / down;
                    const reach = 1 - Math.hypot(x - centreX, y - centreY) / (patch * 1.25);
                    if (reach <= 0) continue;

                    const weight = reach ** 4;
                    surface.sample(
                        x - centreX + hashUnit(seed, ...cell, 3) * surface.meters,
                        y - centreY + hashUnit(seed, ...cell, 4) * surface.meters,
                        sample,
                        hashUnit(seed, ...cell, 5) * Math.PI * 2,
                    );
                    for (let channel = 0; channel < 3; channel++)
                        blended.color[channel] += sample.color[channel] * weight;
                    blended.tilt[0] += sample.tilt[0] * weight;
                    blended.tilt[1] += sample.tilt[1] * weight;
                    blended.roughness += sample.roughness * weight;
                    blended.occlusion += sample.occlusion * weight;
                    total += weight;
                }
            }
            for (let channel = 0; channel < 3; channel++) blended.color[channel] /= total;
            blended.tilt[0] /= total;
            blended.tilt[1] /= total;
            blended.roughness /= total;
            blended.occlusion /= total;
            paintPhoto(texel, surface, blended, { color, roughness, contrast });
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
