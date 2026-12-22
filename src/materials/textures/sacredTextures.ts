import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { WindowPalette } from '../../shared/windowDesign';
import { windowPalettes } from '../../shared/windowDesign';
import { mixRgb, type Rgb, rgbFromHex, writeRgb } from './colors';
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

/** The panes across and up the glass of a great window: irregular pieces, taller than they are wide. */
const greatPanes = [22, 26] as const;

/**
 * The glass of one great window from its sill (v 0) to its head (v 1), in the colours of `palette`: hundreds of
 * irregular pieces in lead, each its own shade of the colour at its height, some of an accent, streaked and
 * shaded as painted glass is.
 */
export const greatGlassTexture = (seed: number, palette: WindowPalette, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const { stops, accents } = windowPalettes[palette];
    const colors = stops.map(rgbFromHex);
    const rare = accents.map(rgbFromHex);
    const at = (up: number): Rgb => {
        const place = Math.min(0.9999, Math.max(0, up)) * 3;
        return mixRgb(colors[Math.floor(place)], colors[Math.floor(place) + 1], smoothstep(0, 1, place % 1));
    };
    const [columns, rows] = greatPanes;
    const pieceAt = (column: number, row: number): [number, number] => [
        column + 0.5 + (hashUnit(seed, column, row, 1) - 0.5) * 0.85,
        row + 0.5 + (hashUnit(seed, column, row, 2) - 0.5) * 0.85,
    ];
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const [x, y] = [u * columns, v * rows];
                let [nearest, second] = [9, 9];
                let [pieceX, pieceY] = [0, 0];
                for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++)
                    for (let column = Math.floor(x) - 1; column <= Math.floor(x) + 1; column++) {
                        const [px, py] = pieceAt(column, row);
                        const distance = Math.hypot(px - x, py - y);
                        if (distance < nearest) {
                            second = nearest;
                            nearest = distance;
                            [pieceX, pieceY] = [column, row];
                        } else if (distance < second) second = distance;
                    }
                if (second - nearest < 0.075) {
                    writeRgb(texel.color, lead);
                    return;
                }
                const roll = hashUnit(seed, pieceX, pieceY, 3);
                const shade = hashUnit(seed, pieceX, pieceY, 4);
                const wander = hashUnit(seed, pieceX, pieceY, 5) - 0.5;
                const color = roll > 0.86 ? rare[roll > 0.93 ? 1 : 0] : at(v + wander * 0.5);
                const painted = 0.8 + (noise.sample(u, v, 40) - 0.5) * 0.7;
                const rim = smoothstep(0.075, 0.3, second - nearest) * 0.35 + 0.65;
                const deep = color.map((channel) => channel ** 1.5) as Rgb;
                writeRgb(texel.color, deep, Math.min(1, (0.5 + shade * 0.6) * painted * rim * 1.15));
            })
            .colorImage(),
    };
};
