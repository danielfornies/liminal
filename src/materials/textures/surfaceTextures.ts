import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import type { PhotoName } from './photoCatalog';
import { overlayPhoto, scatteredPhoto, tiledPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureOptions } from './TexelCanvas';

type PlasterOptions = TextureOptions & {
    /** The metres the texture covers along `u` and `v`. Without them it is painted alone, with no photograph. */
    meters?: Vec2;
    /** The photograph laid over it. */
    photo?: PhotoName;
};

/**
 * Trowelled plaster, old paint or smooth concrete: soft mottling and fine grit under a photograph's own strokes and pores.
 * Damp stains are the material's `patches`.
 */
export const plasterTexture = ({ seed, color, size = 512, meters, photo = 'plaster' }: PlasterOptions) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    // Strokes and runs go the way the wall stands, so the photograph is shifted and never turned.
    const laid = meters && scatteredPhoto({ seed, meters, photo, patch: 1.1, turned: false, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            const mottle = noise.fractal(u, v, 4, 5);
            const grit = noise.sample(u, v, 256);
            writeRgb(texel.color, color, 1 + (mottle - 0.5) * 0.12 + (grit - 0.5) * 0.02);
            texel.relief = laid ? noise.fractal(u, v, 6, 2) : noise.fractal(u, v, 32, 3) * 0.6 + grit * 0.4;
            texel.roughness = 0.78 + mottle * 0.18;
            if (laid) overlayPhoto(texel, laid, u, v);
        })
        .toTextureSet(1.2);
};

/** How much of the photographed pile's own dye a carpet takes: a little, since yellow threads run through it. */
export const pileContrast = 0.15;

/** Commercial loop-pile carpet with traffic wear, its loops from a photograph. */
export const carpetTexture = ({ seed, color, meters, size = 768 }: TextureOptions & { meters: Vec2 }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const pile = scatteredPhoto({ seed, meters, photo: 'carpet', patch: 0.5, turned: false, canvas });
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const fibre = hashUnit(seed, x, y);
            const wear = noise.fractal(u, v, 3, 4);
            writeRgb(texel.color, color, 0.87 + fibre * 0.14 + (wear - 0.5) * 0.22);
            texel.relief = fibre * 0.5;
            texel.roughness = 0.97;
            overlayPhoto(texel, pile, u, v, pileContrast);
        })
        .toTextureSet(1.5);
};

/** Faded vertical-stripe wallpaper with a small diamond motif. Water stains are the material's `patches`. */
export const wallpaperTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const stripe = (u * 8) % 1;
            const band = stripe < 0.5 ? 1 : 0.965;
            const seam = Math.min(stripe, Math.abs(stripe - 0.5), 1 - stripe) < 0.006 ? 0.93 : 1;
            const cellU = ((u * 16) % 1) - 0.5;
            const cellV = ((v * 16) % 1) - 0.5;
            const motif = Math.abs(cellU) + Math.abs(cellV) < 0.16 ? 1.05 : 1;
            writeRgb(texel.color, color, band * seam * motif * (0.97 + noise.sample(u, v, 64) * 0.06));
            texel.relief = noise.sample(u, v, 128) * 0.4 + (motif > 1 ? 0.3 : 0);
            texel.roughness = 0.82;
        })
        .toTextureSet(0.8);
};

/** Felt, its fibres pressed flat with no weave to them. */
export const feltTexture = ({ seed, color, size = 256 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const fuzz = hashUnit(seed, x, y);
            writeRgb(texel.color, color, 0.91 + fuzz * 0.08 + (noise.fractal(u, v, 4, 3) - 0.5) * 0.1);
            texel.relief = fuzz * 0.5;
            texel.roughness = 1;
        })
        .toTextureSet(0.35);
};

/** How strongly the light and dark of the photographed threads show in dyed cloth, which is evener than raw hessian. */
export const weaveContrast = 0.35;

/** Woven fabric, as on office chairs and the walls of an old museum, its threads from a photograph. */
export const fabricTexture = ({ seed, color, meters, size = 512 }: TextureOptions & { meters: Vec2 }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const threads = tiledPhoto({ meters, photo: 'hessian', canvas });
    return canvas
        .paint((texel, { u, v }) => {
            writeRgb(texel.color, color, 0.95 + (noise.fractal(u, v, 4, 3) - 0.5) * 0.1);
            texel.relief = 0.5;
            texel.roughness = 1;
            overlayPhoto(texel, threads, u, v, weaveContrast);
        })
        .toTextureSet(1);
};
