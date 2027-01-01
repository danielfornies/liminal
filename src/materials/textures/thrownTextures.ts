import { clamp, lerp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import { type InkedOptions, type Texel, TexelCanvas } from './TexelCanvas';

/** Patterns in two flat inks that will not lie flat: they swell, run and stretch, and tile for ever. */

const turn = Math.PI * 2;

/** Paints the texel as `share` of the ink over the ground, matt and level. */
const inked = (texel: Texel, { ground, ink }: Pick<InkedOptions, 'ground' | 'ink'>, share: number): void => {
    const from = ground;
    const to = ink;
    texel.color = [0, 1, 2].map((channel) => lerp(from[channel], to[channel], clamp(share, 0, 1))) as Vec3;
    texel.relief = 0.5;
    texel.roughness = 0.9;
};

/** Spots in staggered rows that grow until they nearly touch and dwindle to a pinprick, in slow waves across the sheet. */
export const swellingSpots = ({ size = 512, ...inks }: InkedOptions) => {
    const count = 16;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            let distance = Number.POSITIVE_INFINITY;
            const row = Math.floor(v * count);
            for (let dy = -1; dy <= 1; dy++) {
                const shift = (((row + dy) % 2) + 2) % 2 ? 0.5 : 0;
                const column = Math.floor(u * count - shift);
                for (let dx = -1; dx <= 1; dx++) {
                    const [cu, cv] = [(column + dx + 0.5 + shift) / count, (row + dy + 0.5) / count];
                    const wave = Math.sin(turn * (cu + cv)) * 0.5 + Math.sin(turn * (2 * cv - cu)) * 0.5;
                    const radius = 0.29 + wave * 0.21;
                    distance = Math.min(distance, Math.hypot((u - cu) * count, (v - cv) * count) - radius);
                }
            }
            inked(texel, inks, 1 - smoothstep(-0.03, 0.03, distance));
        })
        .toTextureSet(0);
};

/** Bands side by side that bend, crowd together and draw apart as the lines of a current do round something under it. */
export const runningBands = ({ size = 512, ...inks }: InkedOptions) =>
    new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const bend =
                0.62 * Math.sin(turn * u) + 0.36 * Math.sin(turn * (2 * u + v)) + 0.5 * Math.sin(turn * (v - u));
            const wave = Math.sin(turn * (9 * v + bend));
            inked(texel, inks, smoothstep(-0.12, 0.12, wave));
        })
        .toTextureSet(0);

/** A net drawn by hand, loop after loop, no two of them alike and none left out. */
export const looseNet = ({ seed, size = 512, ...inks }: InkedOptions) => {
    const count = 15;
    const knot = (column: number, row: number, axis: string) =>
        hashUnit(seed, ((column % count) + count) % count, ((row % count) + count) % count, axis);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, row] = [Math.floor(u * count), Math.floor(v * count)];
            let [nearest, second] = [9, 9];
            for (let dy = -2; dy <= 2; dy++)
                for (let dx = -2; dx <= 2; dx++) {
                    const [x, y] = [column + dx, row + dy];
                    const distance = Math.hypot(
                        x + 0.15 + knot(x, y, 'x') * 0.7 - u * count,
                        y + 0.15 + knot(x, y, 'y') * 0.7 - v * count,
                    );
                    if (distance < nearest) [nearest, second] = [distance, nearest];
                    else if (distance < second) second = distance;
                }
            inked(texel, inks, 1 - smoothstep(0.12, 0.24, second - nearest));
        })
        .toTextureSet(0);
};
