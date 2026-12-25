import { hashUnit } from '../../shared/random';
import { type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

const [oak, gilt]: [Rgb, Rgb] = [
    [0.2, 0.115, 0.06],
    [0.86, 0.66, 0.26],
];

/**
 * An honours board: two columns of names in gilt on dark oak, a year before each, in letters of no alphabet, some of them
 * worn thin.
 */
export const honoursBoardTexture = (seed: number, size = 1024): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const [columns, lines, places] = [2, 20, 34];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, line] = [Math.floor(u * columns), Math.floor(v * lines)];
            const [across, down] = [u * columns - column, v * lines - line];
            const place = Math.floor(across * places);
            const [x, y] = [across * places - place, (down - 0.24) / 0.52];
            const roll = (salt: number) => hashUnit(seed, column, line, salt);
            const from = 9;
            const first = from + 4 + Math.floor(roll(1) * 4);
            const last = first + 6 + Math.floor(roll(2) * 8);
            const isYear = place >= 3 && place < 7;
            const isName = (place >= from && place < first) || (place > first && place < last);
            // Strokes of a letter: two uprights or one, and a bar at one of three heights.
            const letter = (salt: number) => hashUnit(seed, column * 64 + place, line, salt);
            const upright = (x > 0.16 && x < 0.36) || (letter(3) > 0.45 && x > 0.62 && x < 0.82);
            const height = [0.08, 0.5, 0.92][Math.floor(letter(4) * 3)];
            const bar = Math.abs(y - height) < 0.1 && x > 0.16 && x < 0.82;
            const isInk = (isYear || isName) && y > 0 && y < 1 && (upright || bar);
            const grain = noise.fractal(u, v * 0.12, 60, 3);
            const worn = noise.fractal(u, v, 9, 3) > 0.62;
            if (isInk) writeRgb(texel.color, gilt, worn ? 0.55 : 0.95);
            else writeRgb(texel.color, oak, 0.8 + grain * 0.45);
            texel.relief = isInk ? 0.8 : 0.5 + grain * 0.1;
            texel.roughness = isInk ? 0.3 : 0.5;
        })
        .toTextureSet(0.8);
};
