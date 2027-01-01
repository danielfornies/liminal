import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/** Concrete cast in vertical flutes, a shadow in every groove, and water stains running down from the top. */
export const flutedConcreteTexture = ({
    seed,
    color,
    flutes = 12,
    size = 512,
}: TextureOptions & {
    flutes?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const across = (u * flutes) % 1;
            const groove = smoothstep(0.34, 0.5, Math.abs(across - 0.5));
            const streak = smoothstep(0.5, 0.9, noise.fractal(u, v, 24, 3, 3)) * (0.4 + v * 0.6);
            const grain = noise.sample(u, v, 128);
            writeRgb(texel.color, color, 0.95 - groove * 0.28 - streak * 0.2 + grain * 0.06);
            texel.relief = 0.7 - groove * 0.6 + grain * 0.1;
            texel.roughness = 0.88;
        })
        .toTextureSet(2.4);
};

/** Concrete gone dark where water has run over it for years: long vertical stains, green at the foot. */
export const waterStainedConcreteTexture = ({
    seed,
    color,
    stain,
    size = 512,
}: TextureOptions & {
    stain: Rgb;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const run = noise.fractal(u, v, 40, 3, 2);
            const wet = smoothstep(0.5, 0.78, run) * (0.5 + v * 0.5);
            const pits = smoothstep(0.7, 0.9, noise.sample(u, v, 160));
            writeRgb(texel.color, mixRgb(color, stain, wet), 0.92 + noise.sample(u, v, 64) * 0.1 - pits * 0.12);
            texel.relief = 0.6 - pits * 0.4 + noise.sample(u, v, 96) * 0.1;
            texel.roughness = 0.9 - wet * 0.25;
        })
        .toTextureSet(1.6);
};

/** Steel tread plate: raised diamonds in a staggered grid, worn bright on their tops. */
export const diamondPlateTexture = ({
    seed,
    color,
    diamonds = 8,
    size = 512,
}: TextureOptions & {
    diamonds?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const row = Math.floor(v * diamonds);
            const x = (u * diamonds + (row % 2) * 0.5) % 1;
            const y = (v * diamonds) % 1;
            // A lozenge long in one direction in even rows, in the other in odd.
            const [a, b] = row % 2 ? [0.5 - Math.abs(x - 0.5) * 0.7, y] : [x, 0.5 - Math.abs(y - 0.5) * 0.7];
            const lozenge = smoothstep(0.38, 0.3, Math.abs(a - 0.5) * 1.8 + Math.abs(b - 0.5) * 0.9);
            const wear = noise.fractal(u, v, 12, 3);
            writeRgb(texel.color, color, 0.78 + lozenge * 0.24 + wear * 0.1 - smoothstep(0.7, 0.95, wear) * 0.15);
            texel.relief = lozenge * 0.9;
            texel.roughness = 0.45 + (1 - lozenge) * 0.3;
        })
        .toTextureSet(2.8);
};

/** Riveted steel plates, each a little off in tone, rust blooming from the seams. */
export const rivetedPlateTexture = ({
    seed,
    color,
    rust,
    plates = 2,
    size = 512,
}: TextureOptions & {
    rust: Rgb;
    plates?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [cu, cv] = [(u * plates) % 1, (v * plates * 1.5) % 1];
            const plate = hash(seed, Math.floor(u * plates), Math.floor(v * plates * 1.5));
            const seam = smoothstep(0.035, 0.005, Math.min(cu, 1 - cu, cv, 1 - cv));
            const edge = Math.min(cu, 1 - cu, cv, 1 - cv);
            const rivetU = (cu * 8) % 1;
            const rivetV = (cv * 8) % 1;
            const rivet = edge < 0.1 && Math.hypot(rivetU - 0.5, rivetV - 0.5) < 0.2 ? 1 : 0;
            const bloom = smoothstep(0.45, 0.8, noise.fractal(u, v, 10, 4) + smoothstep(0.2, 0, edge) * 0.35);
            const tone = 0.82 + hashUnit(plate, 1) * 0.2;
            writeRgb(texel.color, mixRgb(color, rust, bloom), tone - seam * 0.4 + rivet * 0.1);
            texel.relief = 0.6 - seam * 0.5 + rivet * 0.25;
            texel.roughness = 0.55 + bloom * 0.35;
        })
        .toTextureSet(2.2);
};

/**
 * Old paint on steel left out for years: it has lifted in flakes with sharp, curled edges, a rim of pale primer round
 * each, and under it the rust stands in scales from orange to nearly black, and has run down over what is left.
 */
export const peelingPaintTexture = ({
    seed,
    paint,
    meters,
    size = 512,
}: {
    seed: number;
    paint: Rgb;
    meters: Vec2;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const rusted = scatteredPhoto({ seed, meters, photo: 'rust', canvas });
    const [fresh, old, primer]: Rgb[] = [
        [0.36, 0.16, 0.06],
        [0.16, 0.078, 0.042],
        [0.42, 0.35, 0.28],
    ];
    return canvas
        .paint((texel, { u, v }) => {
            const flakes = noise.fractal(u, v, 11, 6);
            const left = smoothstep(0.3, 0.35, flakes);
            const rim = smoothstep(0.27, 0.32, flakes) * (1 - left);
            const scale = noise.fractal(u, v, 26, 4);
            const pits = smoothstep(0.62, 0.8, noise.sample(u, v, 90));
            const runs = smoothstep(0.52, 0.76, noise.fractal(u, v, 40, 3)) * 0.65;
            const rust = mixRgb(old, fresh, smoothstep(0.3, 0.68, scale));
            const coat = mixRgb(paint, mixRgb(old, fresh, 0.6), Math.max(runs, smoothstep(0.46, 0.31, flakes) * 0.5));
            writeRgb(
                texel.color,
                mixRgb(mixRgb(rust, primer, rim * 0.3), coat, left),
                0.9 + noise.sample(u, v, 120) * 0.16 - pits * (left ? 0.05 : 0.3),
            );
            texel.relief = 0.42 + left * 0.3 + rim * 0.34 + (1 - left) * (scale - 0.5) * 0.5 - pits * 0.12;
            texel.roughness = 0.93 - left * 0.4 + runs * left * 0.3;
            overlayPhoto(texel, rusted, u, v, 1 - left * 0.75);
        })
        .toTextureSet(2.6);
};

/** Black and yellow bars slanting across a floor, scuffed by years of boots. */
export const hazardStripeTexture = ({
    seed,
    base,
    stripe,
    bars = 6,
    size = 512,
}: {
    seed: number;
    base: Rgb;
    stripe: Rgb;
    bars?: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const band = (u * bars + v * bars) % 1 < 0.5;
            const scuff = smoothstep(0.55, 0.9, noise.fractal(u, v, 16, 4));
            writeRgb(texel.color, mixRgb(band ? stripe : base, base, scuff * 0.7), 0.9 + noise.sample(u, v, 128) * 0.1);
            texel.relief = 0.5 + noise.sample(u, v, 64) * 0.1;
            texel.roughness = 0.7 + scuff * 0.2;
        })
        .toTextureSet(0.6);
};

/** A conveyor belt: dark rubber ribbed across its run, a worn bright track down the middle. */
export const conveyorBeltTexture = ({
    seed,
    color,
    ribs = 24,
    size = 512,
}: TextureOptions & {
    ribs?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const rib = smoothstep(0.1, 0.5, Math.abs(((v * ribs) % 1) - 0.5));
            const track = smoothstep(0.35, 0, Math.abs(u - 0.5));
            writeRgb(texel.color, color, 0.7 + rib * 0.2 + track * 0.15 + noise.sample(u, v, 96) * 0.08);
            texel.relief = rib * 0.8;
            texel.roughness = 0.8 - track * 0.25;
        })
        .toTextureSet(1.8);
};

/** Slats of old timber, laid close, grey where they have been walked on and dark where they have not. */
export const slatFloorTexture = ({
    seed,
    color,
    slats = 10,
    size = 512,
}: TextureOptions & {
    slats?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const slat = Math.floor(u * slats);
            const local = (u * slats) % 1;
            const gap = smoothstep(0.06, 0.01, Math.min(local, 1 - local));
            const tone = 0.72 + hashUnit(seed, slat) * 0.35;
            const grain = noise.fractal(u, v, slats * 2, 3, 3) * 0.2;
            writeRgb(texel.color, color, (tone + grain) * (1 - gap * 0.7));
            texel.relief = 0.6 - gap * 0.55 + grain * 0.3;
            texel.roughness = 0.82;
        })
        .toTextureSet(2);
};

/**
 * What shows through translucent glass of the rooms behind it, as a glow map: pools of lamplight, curtains hanging in
 * folds, a blind half down, and rooms further in that are only just lit.
 */
export const veiledWindowTexture = (seed: number, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const pool = smoothstep(0.3, 0.72, noise.fractal(u, v, 5, 3));
                const drawn = smoothstep(0.45, 0.6, noise.sample(u, v, 4));
                const folds = 0.5 + 0.5 * Math.sin((u * 46 + noise.sample(u, v, 6) * 0.6) * Math.PI * 2);
                const blind = smoothstep(0.55, 0.62, noise.sample(v, u, 5));
                const slats = 0.5 + 0.5 * Math.sin(v * 60 * Math.PI * 2);
                const veil = 1 - drawn * (0.2 + folds * 0.3) - blind * slats * 0.35;
                writeRgb(texel.color, [1, 1, 1], (0.16 + pool * 0.84) * veil);
            })
            .colorImage(),
    };
};
