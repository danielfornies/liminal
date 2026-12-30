import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { fittedTo, overlayPhoto, paintPhoto, photo, photoTexel, scatteredPhoto, texelMetersOf } from './surfacePhotos';
import { TexelCanvas, type TextureOptions } from './TexelCanvas';

/** The rock of a cave: its colour, the stain water leaves running down it, and how it is pitted and wet. */
type CaveRockOptions = TextureOptions & {
    stain: Rgb;
    /** How much of it water runs over and darkens, from 0 to 1. */
    wetness: number;
    /** How deeply it is pocked with small holes, as a gas-blown basalt is, from 0 to 1. */
    pits: number;
    /** How strongly its skin is rucked into ropes, as lava's is where it set flowing, in place of the stains water leaves. */
    ropes?: number;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
};

/** How far apart the ropes of a lava's skin lie, in metres. */
const ropeMeters = 0.2;

/**
 * The rock of a cave wall as water leaves it: knobbly and dished at every scale, mottled rather than
 * bedded, with streaks of wet and mineral stain running straight down it and a glisten where they run, its
 * fissures and grit from a photograph of real rock.
 */
export const caveRockTexture = ({
    seed,
    color,
    size = 512,
    stain,
    wetness,
    pits,
    ropes = 0,
    meters,
}: CaveRockOptions) => {
    const ropesDown = Math.round(meters[1] / ropeMeters);
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const rock = scatteredPhoto({ seed, meters, photo: 'rock', patch: 1.2, canvas });
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const knobs = noise.fractal(u, v, 3, 4);
            const dish = smoothstep(0.35, 0.7, noise.fractal(u + 0.31, v + 0.17, 6, 3));
            const run = noise.fractal(u, v, 22, 2, 2);
            const streak = ropes ? 0 : smoothstep(0.58, 0.78, run) * (0.4 + 0.6 * noise.sample(u, v, 4, 1));
            const bow = noise.fractal(u + 0.13, v, 4, 4) * 9;
            const rucked = smoothstep(0.44, 0.66, noise.fractal(u, v + 0.41, 4, 3)) * ropes;
            const furrow = (0.5 + 0.5 * Math.cos((v * ropesDown + bow) * Math.PI * 2)) ** 2 * rucked;
            const pit = smoothstep(0.72, 0.84, noise.sample(u, v, 70)) * pits;
            const wet = Math.min(1, streak * wetness * 1.4 + wetness * 0.2);
            const tint = mixRgb(color, stain, Math.max(streak * 0.7, furrow * 0.2));
            writeRgb(
                texel.color,
                tint,
                0.72 +
                    knobs * 0.42 -
                    dish * 0.12 -
                    wet * 0.22 -
                    pit * 0.35 -
                    furrow * 0.1 +
                    (hashUnit(seed, x, y) - 0.5) * 0.05,
            );
            texel.relief = knobs * 0.7 + (1 - dish) * 0.2 - pit * 0.4 - furrow * 0.4 + noise.sample(u, v, 96) * 0.12;
            texel.roughness = 0.86 - wet * 0.5 - rucked * 0.18;
            overlayPhoto(texel, rock, u, v);
        })
        .toTextureSet(2.6);
};

/**
 * The rock of a crag in the open: split along its joints, its faces flaked and its edges sharp, from a photograph of a
 * cliff laid the right way up, weathered paler where it stands proud and stained below its cracks. Drawn finer than
 * most, for it is walked right up to.
 */
export const cragRockTexture = ({ seed, color, size = 768, stain, wetness, meters }: Omit<CaveRockOptions, 'pits'>) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const cliff = scatteredPhoto({ seed, meters, photo: 'cliff', patch: 1.85, turned: false, edge: 16, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            const weather = noise.fractal(u, v, 3, 4);
            const run = smoothstep(0.56, 0.78, noise.fractal(u, v, 14, 2, 2)) * noise.sample(u, v, 4, 1);
            const wet = Math.min(1, run * wetness * 1.5 + wetness * 0.15);
            writeRgb(texel.color, mixRgb(color, stain, run * 0.75), 0.86 + weather * 0.42 - wet * 0.2);
            texel.relief = weather * 0.8;
            texel.roughness = 0.88 - wet * 0.45;
            overlayPhoto(texel, cliff, u, v, 1.15);
        })
        .toTextureSet(1.6);
};

/** Stones laid dry in a wall, thin and long, `color` over all of them. */
export const dryStoneTexture = ({ seed, color, meters, size = 512 }: TextureOptions & { meters: Vec2 }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const stones = photo('dryStone', texelMetersOf(canvas, meters));
    const [fitU, fitV] = meters.map((length) => fittedTo(length, stones));
    const sample = photoTexel();
    return canvas
        .paint((texel, { u, v }) => {
            stones.sample(u * meters[0] * fitU, v * meters[1] * fitV, sample);
            const shade = 0.82 + noise.fractal(u, v, 3, 3) * 0.36;
            paintPhoto(texel, stones, sample, { color, roughness: 0.9, shade });
            texel.relief = 0.5;
        })
        .toTextureSet(1);
};

/**
 * Flowstone: calcite poured over rock in smooth, rippled sheets, banded cream, amber and rose, the
 * ripples running across the way the water went.
 */
export const flowstoneTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    const amber: Rgb = [0.62, 0.42, 0.24];
    const rose: Rgb = [0.72, 0.52, 0.46];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const warp = noise.fractal(u, v, 3, 3) * 1.6;
            const ripple = 0.5 + 0.5 * Math.sin((v * 18 + warp) * Math.PI * 2);
            const band = noise.fractal(u, v, 2, 4, 6);
            const tint = mixRgb(
                mixRgb(color, amber, smoothstep(0.35, 0.75, band) * 0.3),
                rose,
                smoothstep(0.55, 0.9, noise.fractal(u, v, 9, 3)) * 0.35,
            );
            writeRgb(texel.color, tint, 0.82 + ripple * 0.12 + band * 0.1);
            texel.relief = ripple * 0.6 + band * 0.3;
            texel.roughness = 0.38 + ripple * 0.15;
        })
        .toTextureSet(1.6);
};

/** One abstract mark at `[dx, dy]` from its centre, `radius` out: rings, a wavering line, dots with bars, or a cross. */
const markOf = (kind: number, dx: number, dy: number, radius: number): number => {
    if (kind === 0)
        return smoothstep(0.03, 0.015, Math.abs(radius - 0.2)) + smoothstep(0.03, 0.015, Math.abs(radius - 0.1));
    if (kind === 1)
        return smoothstep(0.03, 0.015, Math.abs(dy - Math.sin(dx * 18) * 0.05)) * smoothstep(0.34, 0.3, Math.abs(dx));
    if (kind === 2)
        return (
            smoothstep(0.045, 0.03, radius) * (Math.floor((dx + 1) * 6) % 2 ? 1 : 0) +
            smoothstep(0.035, 0.02, Math.abs(Math.abs(dx) - 0.18)) * smoothstep(0.25, 0.2, Math.abs(dy))
        );
    return (
        smoothstep(0.03, 0.02, Math.abs(dx)) * smoothstep(0.3, 0.26, Math.abs(dy)) +
        smoothstep(0.03, 0.02, Math.abs(dy - 0.1)) * smoothstep(0.2, 0.16, Math.abs(dx))
    );
};

/**
 * A wall of rock painted with abstract marks in red ochre and white: dots in rows, hands, wavering lines
 * and concentric rings, none of them a letter, set on a ground of pale sandstone.
 */
export const pictographTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    const ochre: Rgb = [0.52, 0.17, 0.1];
    const chalk: Rgb = [0.88, 0.84, 0.74];
    const cell = 4;
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const grain = noise.fractal(u, v, 6, 4);
            let paint = 0;
            let white = 0;
            for (let cx = 0; cx < cell; cx++) {
                for (let cy = 0; cy < cell; cy++) {
                    const roll = hashUnit(seed, cx, cy);
                    if (roll < 0.25) continue;

                    const [mx, my] = [
                        (cx + 0.2 + hashUnit(seed, cx, cy, 1) * 0.6) / cell,
                        (cy + 0.2 + hashUnit(seed, cx, cy, 2) * 0.6) / cell,
                    ];
                    const [dx, dy] = [(u - mx) * cell, (v - my) * cell];
                    const radius = Math.hypot(dx, dy);
                    const kind = Math.floor(roll * 12) % 4;
                    const mark = markOf(kind, dx, dy, radius);
                    if (roll > 0.7) white = Math.max(white, mark);
                    else paint = Math.max(paint, mark);
                }
            }
            const worn = smoothstep(0.3, 0.7, grain);
            const stone = mixRgb(color, [color[0] * 0.8, color[1] * 0.72, color[2] * 0.66], grain);
            const withOchre = mixRgb(stone, ochre, Math.min(1, paint) * (0.9 - worn * 0.5));
            writeRgb(
                texel.color,
                mixRgb(withOchre, chalk, Math.min(1, white) * (0.85 - worn * 0.4)),
                0.9 + (hashUnit(seed, x, y) - 0.5) * 0.08,
            );
            texel.relief = 0.55 + grain * 0.3 - (paint + white) * 0.04;
            texel.roughness = 0.9;
        })
        .toTextureSet(1.4);
};

/** Bat droppings and cave earth: near-black and brown clots over dry grey dust, a crust of pale where it dried. */
export const guanoTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const clot = smoothstep(0.5, 0.7, noise.sample(u, v, 36));
            const crust = smoothstep(0.58, 0.78, noise.fractal(u, v, 18, 3));
            const base = mixRgb(mixRgb(color, [0.04, 0.03, 0.025], clot * 0.7), [0.62, 0.6, 0.55], crust * 0.35);
            writeRgb(texel.color, base, 0.85 + (hashUnit(seed, x, y) - 0.5) * 0.2);
            texel.relief = clot * 0.5 + crust * 0.3 + noise.sample(u, v, 110) * 0.2;
            texel.roughness = 0.94;
        })
        .toTextureSet(2);
};
