import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/**
 * Glass for a cathedral's windows, lit from behind: jewel-coloured panes in dark lead cames, and a rose
 * window's wheel. Each is a glow map in colour; the material's own colour tints it only a little.
 */

const lead: Rgb = [0.03, 0.028, 0.03];

/** The jewel tones a pane may take, as sRGB: ruby, sapphire, amber, emerald, violet and a pale clear. */
export const jewels = {
    ruby: [0.86, 0.1, 0.14],
    sapphire: [0.14, 0.3, 0.95],
    amber: [1, 0.68, 0.16],
    emerald: [0.12, 0.7, 0.34],
    violet: [0.56, 0.22, 0.86],
    clear: [0.95, 0.9, 0.82],
} as const satisfies Record<string, Rgb>;

export type Jewel = keyof typeof jewels;

/** A pane's colour, drawn from `palette` by the `weights` of each jewel, the same for the same pane. */
const paneColor = (seed: number, palette: Partial<Record<Jewel, number>>, a: number, b: number): Rgb => {
    const entries = Object.entries(palette) as [Jewel, number][];
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = hashUnit(seed, a, b) * total;
    for (const [jewel, weight] of entries) {
        roll -= weight;
        if (roll <= 0) return jewels[jewel];
    }
    return jewels.clear;
};

/**
 * A tall lancet's glass: panes in a grid of `columns` by `rows` lead cames, with a diamond set in each
 * pane's heart, mostly of the `palette`'s heavier jewels, some panes darker than the rest.
 */
export const stainedGlassTexture = (
    seed: number,
    palette: Partial<Record<Jewel, number>>,
    columns = 3,
    rows = 8,
    size = 256,
): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const [paneU, paneV] = [(u * columns) % 1, (v * rows) % 1];
                const [column, row] = [Math.floor(u * columns), Math.floor(v * rows)];
                const edge = Math.min(paneU, 1 - paneU, paneV, 1 - paneV);
                if (edge < 0.045) {
                    writeRgb(texel.color, lead);
                    return;
                }
                const [dx, dy] = [paneU - 0.5, paneV - 0.5];
                const diamond = Math.abs(dx) + Math.abs(dy) < 0.26;
                const base = paneColor(seed, palette, column, row);
                const inset = paneColor(seed + 1, palette, column, row);
                const color = diamond ? mixRgb(base, inset, 0.8) : base;
                const dim = 0.55 + hashUnit(seed, column, row, 3) * 0.45;
                const rim = diamond && Math.abs(dx) + Math.abs(dy) > 0.23 ? 0.2 : 1;
                writeRgb(texel.color, color, dim * rim * (0.9 + (noise.sample(u, v, 24) - 0.5) * 0.3));
            })
            .colorImage(),
    };
};

/**
 * A rose window: a wheel of spokes between a hub and a rim, a ring of roundels between them, the rest
 * jewel-coloured petals, all in lead. The square's corners are dark stone, where the wheel does not reach.
 */
export const roseWindowTexture = (seed: number, size = 512): TextureSet => {
    const spokes = 12;
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const [x, y] = [u - 0.5, v - 0.5];
                const radius = Math.hypot(x, y) * 2;
                if (radius > 1) {
                    writeRgb(texel.color, lead, 0.4);
                    return;
                }
                const angle = Math.atan2(y, x);
                const wedge = ((angle / (Math.PI * 2) + 1) * spokes) % 1;
                const spoke = Math.min(wedge, 1 - wedge) * radius * Math.PI * 2 * 0.5;
                const ring = [0.16, 0.5, 0.78, 0.97].some((at) => Math.abs(radius - at) < 0.022);
                if (radius > 0.96 || radius < 0.14 || ring || spoke < 0.012) {
                    writeRgb(texel.color, lead);
                    return;
                }
                const band = radius < 0.5 ? 0 : radius < 0.78 ? 1 : 2;
                const petal = Math.floor(((angle / (Math.PI * 2) + 1) * spokes) % spokes);
                const roundel = band === 1 && Math.hypot(wedge - 0.5, (radius - 0.64) * 3.2) < 0.34;
                const palette: Partial<Record<Jewel, number>> =
                    band === 0
                        ? { amber: 3, ruby: 1 }
                        : band === 1
                          ? { ruby: 2, violet: 1, sapphire: 1 }
                          : { sapphire: 3, emerald: 1, ruby: 1 };
                const color = paneColor(seed + band, palette, petal, roundel ? 1 : 0);
                const glow = 0.7 + 0.3 * smoothstep(0, 0.5, 1 - radius);
                writeRgb(texel.color, color, glow);
            })
            .colorImage(),
    };
};
