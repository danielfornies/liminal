import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import type { PhotoName } from './photoCatalog';
import { overlayPhoto, paintPhoto, type ScatterOptions, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureOptions } from './TexelCanvas';

/**
 * Worn asphalt from a photograph of the real thing, with thin cracks that come and go, sealed with tar. `wetness` from
 * 0 (dry) to 1 (soaked) leaves all of it glossier. The puddles on it are the material's `standingWater`, never drawn here,
 * where each would come back at every repeat.
 */
export const asphaltTexture = ({
    seed,
    color,
    meters,
    size = 1024,
    wetness = 0,
}: TextureOptions & { meters: Vec2; wetness?: number }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const asphalt = scatteredPhoto({ seed, meters, photo: 'asphalt', canvas });
    const tar: Rgb = [0.05, 0.05, 0.055];
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const grain = hashUnit(seed, x, y);
            const stone = grain > 0.93 ? 1.35 : grain < 0.08 ? 0.7 : 1;
            const patch = noise.fractal(u, v, 3, 4);
            const jag = (noise.sample(u, v, 70) - 0.5) * 0.012;
            const crackField = Math.abs(noise.fractal(u + jag, v - jag, 4, 4) - 0.5);
            const crack = smoothstep(0.007, 0.001, crackField) * smoothstep(0.42, 0.62, noise.fractal(u, v, 5, 2));
            const base = mixRgb(color, tar, crack * 0.6 + (patch - 0.5) * 0.14);
            writeRgb(texel.color, base, stone * (0.96 + patch * 0.08));
            texel.relief = grain * 0.5 + (1 - crack) * 0.4 + patch * 0.1;
            texel.roughness = 0.86 - wetness * 0.35;
            overlayPhoto(texel, asphalt, u, v, 1);
        })
        .toTextureSet(1.6);
};

/**
 * Ground from a photograph of the real thing, toned to `color` and laid in patches (see {@link scatteredPhoto}). `cracks` is how
 * dark the cracks stand in it that years of sun have opened, from 0, none, to 1.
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
    cracks = 0,
    size = 1024,
}: TextureOptions &
    Omit<ScatterOptions, 'photo' | 'canvas'> & {
        ground: PhotoName;
        roughness?: number;
        contrast?: number;
        cracks?: number;
    }) => {
    const canvas = new TexelCanvas(size);
    const noise = new PeriodicNoise(seed);
    const scattered = scatteredPhoto({ seed, meters, photo: ground, patch, turned, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            paintPhoto(texel, scattered.photo, scattered.at(u, v), { color, roughness, contrast });
            texel.relief = 0.5;
            if (!cracks) return;

            // Hairlines that wander and give out, a web of finer ones where the ground has given most, and grime along both.
            const given = noise.fractal(v, u, 2, 3);
            const long =
                smoothstep(0.0055, 0.001, Math.abs(noise.fractal(u, v, 3, 7) - 0.5)) * smoothstep(0.4, 0.56, given);
            const web = smoothstep(0.013, 0.003, Math.abs(noise.fractal(u, v, 11, 4) - 0.5));
            const crack = Math.max(long, web * smoothstep(0.56, 0.68, given) * 0.75) * cracks;
            const worn = 1 + (noise.fractal(u, v, 3, 4) - 0.5) * 0.3;
            for (let channel = 0; channel < 3; channel++) texel.color[channel] *= (1 - crack * 0.5) * worn;
            texel.relief = 0.5 - crack * 0.35;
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
}: TextureOptions & { meters: Vec2; slurry: number }) => {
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
}: TextureOptions & { meters: Vec2; crests: number }) => {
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
