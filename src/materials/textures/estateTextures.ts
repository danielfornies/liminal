import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureOptions } from './TexelCanvas';

/** What only the estate on the hill is made of: its stones laid like a puzzle, the bark of its planes and its pavements. */

const wrap = (value: number, period: number) => ((value % period) + period) % period;

/**
 * Crazy paving stood up as the foot of a wall: flat stones of any shape, one of `stones` each, fitted together in pale mortar.
 * `cells` is how many stones a repeat holds along a side. `glazed`, they are bits of broken tile instead, clean, bright and smooth.
 */
export const crazyPavingTexture = ({
    seed,
    color,
    stones,
    cells = 6,
    glazed = false,
    size = 512,
}: TextureOptions & { stones: readonly Rgb[]; cells?: number; glazed?: boolean }) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [px, py] = [
                u * cells + (noise.sample(u, v, 14) - 0.5) * 0.22,
                v * cells + (noise.sample(v, u, 14) - 0.5) * 0.22,
            ];
            let [nearest, next, stone] = [9, 9, 0];
            for (let dx = -1; dx <= 1; dx++)
                for (let dy = -1; dy <= 1; dy++) {
                    const [column, row] = [Math.floor(px) + dx, Math.floor(py) + dy];
                    const id = wrap(column, cells) * 97 + wrap(row, cells);
                    const distance = Math.hypot(
                        px - column - 0.12 - hashUnit(seed, id, 1) * 0.76,
                        py - row - 0.12 - hashUnit(seed, id, 2) * 0.76,
                    );
                    if (distance < nearest) [next, nearest, stone] = [nearest, distance, id];
                    else if (distance < next) next = distance;
                }
            const face = smoothstep(0.05, 0.11, next - nearest);
            const tone = stones[Math.floor(hashUnit(seed, stone, 3) * stones.length)];
            const rust = glazed ? 0 : smoothstep(0.52, 0.72, noise.fractal(u, v, 5, 4)) * 0.5;
            const shade = glazed ? 0.86 + hashUnit(seed, stone, 5) * 0.16 : 0.72 + noise.fractal(u, v, 9, 4) * 0.55;
            writeRgb(texel.color, mixRgb(color, mixRgb(tone, stones[0], rust), face), face > 0.5 ? shade : 0.95);
            const uneven = glazed ? 0.02 : 0.2;
            texel.relief = face * (0.5 + hashUnit(seed, stone, 4) * 0.2) + noise.fractal(u, v, 12, 3) * uneven * face;
            texel.roughness = glazed ? 0.8 - face * 0.68 : 0.88;
        })
        .toTextureSet(2);
};

/** The bark of a plane: olive grey plates coming away in patches, cream and pale green where they have. */
export const planeBarkTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    const [cream, sage]: readonly [Rgb, Rgb] = [
        [0.72, 0.68, 0.55],
        [0.47, 0.48, 0.36],
    ];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const older = smoothstep(0.5, 0.525, noise.fractal(u, v, 5, 3));
            const fresh = smoothstep(0.57, 0.59, noise.fractal(v, u, 7, 3));
            const tone = mixRgb(mixRgb(color, sage, older), cream, fresh);
            writeRgb(texel.color, tone, 0.86 + noise.fractal(u, v, 16, 3) * 0.28);
            texel.relief = 0.7 - older * 0.2 - fresh * 0.25;
            texel.roughness = 0.86;
        })
        .toTextureSet(1.2);
};

/**
 * Cement slabs with grooves pressed along them for the wet, `slabs` to a repeat across and along. With `arched` a repeat is one
 * carpet of them, its grooves turning over into one great arch at either end.
 */
export const ribbedPavingTexture = ({
    seed,
    color,
    slabs: [across, along],
    arched = false,
    size = 512,
}: TextureOptions & { slabs: readonly [number, number]; arched?: boolean }) => {
    const noise = new PeriodicNoise(seed);
    const ribs = across * 6;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, row] = [Math.floor(u * across), Math.floor(v * along)];
            const [du, dv] = [Math.abs(u * across - column - 0.5), Math.abs(v * along - row - 0.5)];
            const joint = smoothstep(0.47, 0.49, Math.max(du, dv));
            // Out from the middle in slabs, bent round the centre of the arch past where the straight part ends.
            const [x, end] = [(u - 0.5) * across, Math.max(0, Math.abs(v - 0.5) * along - (along / 2 - across / 2))];
            const out = arched ? Math.hypot(x, end) / across : u;
            const groove = smoothstep(0.3, 0.42, Math.abs(((out * ribs) % 1) - 0.5)) * (out > 0.5 && arched ? 0 : 1);
            const tone = 0.9 + hashUnit(seed, column, row) * 0.16 + (noise.fractal(u, v, 5, 4) - 0.5) * 0.24;
            writeRgb(texel.color, color, tone * (1 - groove * 0.24) * (1 - joint * 0.32));
            texel.relief = 0.7 - groove * 0.4 - joint * 0.6;
            texel.roughness = 0.9;
        })
        .toTextureSet(1.1);
};

/**
 * The pavement of the town: small squares of cement pressed into nine pads each, four of the squares to a repeat along a side,
 * dust in their grooves and one now and then laid new.
 */
export const panotTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    const [tiles, pads] = [4, 3];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, row] = [Math.floor(u * tiles), Math.floor(v * tiles)];
            const [tu, tv] = [u * tiles - column, v * tiles - row];
            const joint = smoothstep(0.465, 0.485, Math.max(Math.abs(tu - 0.5), Math.abs(tv - 0.5)));
            const [pu, pv] = [Math.abs(((tu * pads) % 1) - 0.5), Math.abs(((tv * pads) % 1) - 0.5)];
            const pad = smoothstep(0.47, 0.36, Math.max(pu, pv));
            const own = hashUnit(seed, column, row);
            const isNew = own > 0.93 ? 1.14 : 1;
            const tone = (0.9 + own * 0.14 + (noise.fractal(u, v, 4, 4) - 0.5) * 0.3) * isNew;
            writeRgb(texel.color, color, tone * (0.78 + pad * 0.24) * (1 - joint * 0.35));
            texel.relief = 0.3 + pad * 0.45 - joint * 0.3;
            texel.roughness = 0.92;
        })
        .toTextureSet(1.3);
};

/**
 * Roman tiles in the sun: rows of round backs with gutters between, each row lying over the one below, no two fired alike and
 * lichen on the old ones. A repeat holds `across` backs and `rows` rows, up the roof along v.
 */
export const pantileTexture = ({
    seed,
    clays,
    across,
    rows,
    size = 512,
}: Omit<TextureOptions, 'color'> & { clays: readonly Rgb[]; across: number; rows: number }) => {
    const noise = new PeriodicNoise(seed);
    const lichen: Rgb = [0.42, 0.4, 0.28];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const wander = (noise.sample(u, v, 6) - 0.5) * 0.12;
            const row = Math.floor(v * rows + wander);
            const up = v * rows + wander - row;
            const column = Math.floor(u * across);
            const side = (u * across - column - 0.5) * 2;
            const back = Math.sqrt(Math.max(0, 1 - side * side));
            const id = wrap(row, rows) * 31 + column;
            const clay = clays[Math.floor(hashUnit(seed, id, 1) * clays.length)];
            const grown = smoothstep(0.58, 0.72, noise.fractal(u, v, 5, 4)) * 0.45;
            // The lip of a tile catches the light, and throws the head of the one it lies on into shade.
            const lip = smoothstep(0.1, 0.02, up);
            const shade = smoothstep(0.8, 1, up);
            const tone = (0.62 + back * 0.42) * (0.92 + hashUnit(seed, id, 2) * 0.18) * (1 + lip * 0.12 - shade * 0.4);
            writeRgb(texel.color, mixRgb(clay, lichen, grown), tone);
            texel.relief = back * 0.75 + (1 - up) * 0.22;
            texel.roughness = 0.88;
        })
        .toTextureSet(2.6);
};
