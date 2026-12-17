import type { Vec3 } from '../../types/geometry';

/** An sRGB colour with channels in `[0, 1]`. */
export type Rgb = Vec3;

export const scaleRgb = ([r, g, b]: Rgb, factor: number): Rgb => [r * factor, g * factor, b * factor];

export const mixRgb = (from: Rgb, to: Rgb, t: number): Rgb => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
];

export const rgbFromHex = (hex: string): Rgb => {
    const value = Number.parseInt(hex.replace('#', ''), 16);
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};

/** Writes `color` into `target` without allocating. */
export const writeRgb = (target: Rgb, [r, g, b]: Rgb, factor = 1) => {
    target[0] = r * factor;
    target[1] = g * factor;
    target[2] = b * factor;
};
