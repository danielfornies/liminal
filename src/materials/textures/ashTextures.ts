import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { paintPhoto, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureOptions } from './TexelCanvas';

const wrap = (at: number): number => at - Math.floor(at);

/** How far a grain is bent out of round at a point of the texture. */
const bend = (noise: PeriodicNoise, u: number, v: number): number => (noise.fractal(u, v, 150, 2) - 0.5) * 0.012;

/** One lump at a point: how far out from its middle the point lies, 1 where it meets the next, and a number of its own. */
type Lump = { out: number; own: number };

/** Lumps lying shoulder to shoulder, `across` of them to a repeat, no two of a size. */
const lumpsOf = (seed: number, across: number): ((u: number, v: number) => Lump) => {
    const cells = Array.from({ length: across * across }, (_, index) => {
        const draw = (salt: number) => hashUnit(seed, index % across, Math.floor(index / across), salt);
        return { at: [0.1 + draw(1) * 0.8, 0.1 + draw(2) * 0.8], own: draw(3) };
    });
    const lump: Lump = { out: 0, own: 0 };
    return (u, v) => {
        const [x, y] = [u * across, v * across];
        const [column, row] = [Math.floor(x), Math.floor(y)];
        let [nearest, next] = [9, 9];
        for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
                const cell = cells[((row + dy + across) % across) * across + ((column + dx + across) % across)];
                const away = Math.hypot(column + dx + cell.at[0] - x, row + dy + cell.at[1] - y);
                if (away < nearest) {
                    [next, nearest] = [nearest, away];
                    lump.own = cell.own;
                } else if (away < next) next = away;
            }
        lump.out = nearest / Math.max(next, 1e-4);
        return lump;
    };
};

/**
 * Fine ash the wind has laid: low crooked ripples worn away in places, a paler crust where it has been wet and dried, and
 * `cinder` in ragged grains sunk in it, more of them in some places than in others.
 */
export const driftedAshTexture = ({
    seed,
    color,
    cinder,
    meters,
    size = 1024,
}: TextureOptions & { cinder: Rgb; meters: Vec2 }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const powder = scatteredPhoto({ seed, meters, photo: 'sand', patch: 1.3, canvas });
    const grains = [
        { lump: lumpsOf(seed + 1, 58), share: 0.07, high: 3 },
        { lump: lumpsOf(seed + 2, 128), share: 0.22, high: 1.8 },
        { lump: lumpsOf(seed + 3, 236), share: 0.4, high: 1 },
    ];
    return canvas
        .paint((texel, { u, v }) => {
            const warp = (noise.fractal(u, v, 3, 4) - 0.5) * 4.2 + (noise.fractal(u, v, 11, 2) - 0.5) * 0.9;
            const phase = v * 15 + warp;
            const t = phase - Math.floor(phase);
            const ripple = t < 0.7 ? smoothstep(0, 0.7, t) : 1 - smoothstep(0.7, 1, t);
            const height = ripple * smoothstep(0.42, 0.62, noise.fractal(u, v, 4, 3));
            const broad = noise.fractal(u, v, 2, 4);
            const crust = smoothstep(0.52, 0.66, noise.fractal(u, v, 5, 4));
            const strewn = smoothstep(0.38, 0.7, noise.fractal(u, v, 3, 3));
            paintPhoto(texel, powder.photo, powder.at(u, v), { color, roughness: 0.95, contrast: 0.55 });
            const shade = (0.8 + broad * 0.36) * (0.95 + height * 0.1) * (1 + crust * 0.16);
            const [bentU, bentV] = [wrap(u + bend(noise, u, v)), wrap(v + bend(noise, v, u))];
            let rise = 0;
            let bare = 0;
            for (const { lump, share, high } of grains) {
                const { out, own } = lump(bentU, bentV);
                // Few of them stand clear of the ash, and most of those by no more than their backs.
                const kept = share * strewn ** 2;
                if (own >= kept) continue;

                const reach = 0.16 + (1 - own / kept) * 0.3;
                const clear = 1 - smoothstep(reach * 0.35, reach, out);
                rise = Math.max(rise, clear * high);
                bare = Math.max(bare, clear);
            }
            const ash: Rgb = [texel.color[0] * shade, texel.color[1] * shade, texel.color[2] * shade];
            texel.color = mixRgb(ash, cinder, bare * 0.7);
            texel.tilt[0] *= 0.6;
            texel.tilt[1] *= 0.6;
            texel.relief = height * 2.6 + rise;
        })
        .toTextureSet(1);
};

/**
 * Clinker raked out of a furnace: pitted, round-backed lumps, little ones packed between great ones, some of them burnt
 * towards `rust`, with the ash lying `ash` grey in the hollows.
 */
export const clinkerTexture = ({
    seed,
    color,
    rust,
    ash,
    meters,
    size = 1024,
}: TextureOptions & { rust: Rgb; ash: Rgb; meters: Vec2 }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const crushed = scatteredPhoto({ seed, meters, photo: 'cliff', patch: 0.5, canvas });
    const sizes = [
        { lump: lumpsOf(seed + 1, 21), kept: 0.34, high: 11 },
        { lump: lumpsOf(seed + 2, 39), kept: 0.55, high: 6 },
        { lump: lumpsOf(seed + 3, 83), kept: 1, high: 2.6 },
    ];
    return canvas
        .paint((texel, { u, v }) => {
            // Bent out of true, or the lumps would meet in straight lines as paving does.
            const shift = (salt: number, period: number) => noise.fractal(u + salt, v, period, 3) - 0.5;
            const bentU = wrap(u + shift(0, 31) * 0.045 + shift(0, 90) * 0.014);
            const bentV = wrap(v + shift(0.5, 31) * 0.045 + shift(0.5, 90) * 0.014);
            const pitted = noise.fractal(u, v, 120, 3);
            let height = 0;
            let tone = 0.3;
            for (const { lump, kept, high } of sizes) {
                const { out, own } = lump(bentU, bentV);
                if (own > kept) continue;

                // Round-backed, no two standing as high.
                const rises = Math.sqrt(Math.max(0, 1 - out ** 1.6)) * high * (0.55 + (own / kept) * 0.45);
                if (rises <= height) continue;

                height = rises;
                tone = wrap(own * 37);
            }
            paintPhoto(texel, crushed.photo, crushed.at(u, v), { color, roughness: 0.9, contrast: 1 });
            const burnt =
                smoothstep(0.8, 1, tone) * 0.4 +
                smoothstep(0.56, 0.74, noise.fractal(u, v, 4, 4)) * (0.1 + pitted * 0.4);
            const hollow = 1 - smoothstep(0.4, 3.4, height);
            const filled = hollow * smoothstep(0.42, 0.6, noise.fractal(u, v, 7, 3));
            const shade = (0.72 + tone * 0.45) * (0.75 + pitted * 0.5) * (1 - (hollow - filled) * 0.45);
            writeRgb(texel.color, mixRgb(mixRgb(texel.color, rust, burnt), ash, filled * 0.75), shade);
            texel.relief = height + pitted * 1.6;
            texel.roughness = Math.min(1, texel.roughness + hollow * 0.08);
        })
        .toTextureSet(1);
};
