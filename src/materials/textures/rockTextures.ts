import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type RockOptions = { seed: number; color: Rgb; size?: number };

/**
 * Pale limestone laid in thin beds, wet where water has run down it: cream and grey bands, a dark seam
 * between beds and streaks of damp from the top of the tile to its foot.
 */
export const limestoneTexture = ({ seed, color, size = 512, shadow }: RockOptions & { shadow: Rgb }) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const waver = (noise.fractal(u, v, 2, 3) - 0.5) * 0.3;
            const depth = (v + waver / 12) * 12;
            const bed = Math.floor(depth);
            const local = depth - bed;
            const seam = smoothstep(0.1, 0, Math.min(local, 1 - local));
            const tone = hashUnit(seed, ((bed % 12) + 12) % 12);
            const streak = smoothstep(0.55, 0.8, noise.fractal(u, v, 14, 3, 1));
            const pit = smoothstep(0.62, 0.78, noise.sample(u, v, 64));
            const base = mixRgb(color, shadow, tone * 0.45 + seam * 0.5 + streak * 0.3);
            writeRgb(
                texel.color,
                base,
                0.88 + noise.fractal(u, v, 4, 3) * 0.2 - pit * 0.2 + (hashUnit(seed, x, y) - 0.5) * 0.04,
            );
            texel.relief = 0.6 - seam * 0.4 - pit * 0.25 + noise.sample(u, v, 120) * 0.15;
            texel.roughness = 0.82 - streak * 0.35;
        })
        .toTextureSet(2.2);
};

/**
 * Dark volcanic rock cracked into upright columns, six-sided in the main: a lighter dust on the faces, a
 * black joint between each column and the next.
 */
export const basaltTexture = ({ seed, color, size = 512, columns = 6 }: RockOptions & { columns?: number }) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const [cu, cv] = [u * columns, v * columns * 0.5];
            const row = Math.floor(cv);
            const shifted = cu + (row % 2 ? 0.5 : 0);
            const [fu, fv] = [shifted - Math.floor(shifted), cv - row];
            const edge = Math.min(fu, 1 - fu, fv, 1 - fv);
            const joint = smoothstep(0.1, 0.02, edge + (noise.sample(u, v, 40) - 0.5) * 0.05);
            const column = hashUnit(seed, Math.floor(shifted) % columns, row % 3);
            const dust = smoothstep(0.5, 0.8, noise.fractal(u, v, 5, 3));
            const base = mixRgb(color, [0.05, 0.05, 0.055], joint * 0.9);
            writeRgb(texel.color, base, 0.7 + column * 0.35 + dust * 0.2 + (hashUnit(seed, x, y) - 0.5) * 0.06);
            texel.relief = 0.7 - joint * 0.5 + noise.sample(u, v, 100) * 0.15;
            texel.roughness = 0.82 - dust * 0.1;
        })
        .toTextureSet(2.4);
};

/**
 * Flowstone: calcite poured over rock in smooth, rippled sheets, banded cream, amber and rose, the
 * ripples running across the way the water went.
 */
export const flowstoneTexture = ({ seed, color, size = 512 }: RockOptions) => {
    const noise = new PeriodicNoise(seed);
    const amber: Rgb = [0.62, 0.42, 0.24];
    const rose: Rgb = [0.72, 0.52, 0.46];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const warp = noise.fractal(u, v, 3, 3) * 1.6;
            const ripple = 0.5 + 0.5 * Math.sin((v * 18 + warp) * Math.PI * 2);
            const band = noise.fractal(u, v, 2, 4, 6);
            const tint = mixRgb(
                mixRgb(color, amber, smoothstep(0.4, 0.7, band)),
                rose,
                smoothstep(0.62, 0.85, noise.sample(u, v, 5)),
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
export const pictographTexture = ({ seed, color, size = 512 }: RockOptions) => {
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
export const guanoTexture = ({ seed, color, size = 512 }: RockOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const clot = smoothstep(0.5, 0.7, noise.sample(u, v, 36));
            const crust = smoothstep(0.58, 0.78, noise.fractal(u, v, 4, 3));
            const base = mixRgb(mixRgb(color, [0.04, 0.03, 0.025], clot * 0.7), [0.62, 0.6, 0.55], crust * 0.35);
            writeRgb(texel.color, base, 0.85 + (hashUnit(seed, x, y) - 0.5) * 0.2);
            texel.relief = clot * 0.5 + crust * 0.3 + noise.sample(u, v, 110) * 0.2;
            texel.roughness = 0.94;
        })
        .toTextureSet(2);
};
