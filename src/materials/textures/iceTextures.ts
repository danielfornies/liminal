import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type IceOptions = {
    seed: number;
    /** The colour of the ice where it is deep and clear, and of its cracks, air and frost. */
    deep: Rgb;
    pale: Rgb;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    size?: number;
};

/**
 * The ice of a river or a lake, looked down into: clear and dark, clouded where air froze into it, long white
 * cracks running through it at every scale with fainter ones under them, and strings of bubbles stopped on their
 * way up.
 */
export const iceTexture = ({ seed, deep, pale, meters, size = 1024 }: IceOptions) => {
    const noise = new PeriodicNoise(seed);
    const under = new PeriodicNoise(seed + 1);
    const canvas = new TexelCanvas(size);
    /** How near a point lies to a crack, 1 on it: `width` is the crack's, as a share of the noise it follows. */
    const crackAt = (field: PeriodicNoise, u: number, v: number, period: number, width: number): number => {
        const bend = field.fractal(u, v, period * 2, 3) * 0.05;
        return smoothstep(width, width * 0.15, Math.abs(field.sample(u + bend, v - bend, period) - 0.5));
    };
    const bubbleCells = Math.round(meters[0] * 9);
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const cloud = smoothstep(0.42, 0.78, noise.fractal(u, v, 3, 5));
            const crack =
                Math.max(crackAt(noise, u, v, 3, 0.0035), crackAt(noise, u, v, 7, 0.006) * 0.55) *
                (0.35 + 0.65 * smoothstep(0.35, 0.6, under.fractal(u, v, 4, 2)));
            const sunk = Math.max(crackAt(under, u, v, 5, 0.022), crackAt(under, u, v, 11, 0.03) * 0.5) * 0.22;
            const frost = smoothstep(0.58, 0.8, noise.fractal(u + 0.4, v + 0.2, 9, 3)) * 0.35;
            const [column, row] = [Math.floor(u * bubbleCells), Math.floor(v * bubbleCells)];
            const strung = noise.sample(u, v, 6) > 0.6 && hashUnit(seed, column, row) > 0.62;
            const reach = Math.hypot(
                u * bubbleCells - column - 0.3 - hashUnit(seed, column, row, 1) * 0.4,
                v * bubbleCells - row - 0.3 - hashUnit(seed, column, row, 2) * 0.4,
            );
            const radius = 0.08 + hashUnit(seed, column, row, 3) * 0.2;
            const bubble = strung ? smoothstep(radius, radius * 0.7, reach) * 0.55 : 0;
            const white = Math.min(1, cloud * 0.42 + crack * 0.75 + sunk + bubble * 0.8 + frost * 0.5);
            writeRgb(
                texel.color,
                mixRgb(deep, pale, white),
                0.9 + noise.sample(u, v, 5) * 0.2 + (hashUnit(seed, x, y) - 0.5) * 0.03,
            );
            texel.relief = 0.5 + noise.fractal(u, v, 4, 3) * 0.16 - crack * 0.22 + frost * 0.08;
            texel.roughness = 0.1 + crack * 0.4 + frost * 0.7 + cloud * 0.12;
        })
        .toTextureSet(1.6);
};
