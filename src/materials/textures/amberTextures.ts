import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, scaleRgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** The amber halls' own surfaces: a written scroll, and the face of the sun. */

/**
 * Parchment written over in two columns, thirty-two lines to a repeat: words of every length in brown ink, their strokes
 * thick and thin, a red initial now and then and a gap where a paragraph ends.
 */
export const writtenScrollTexture = (seed: number, size = 1024): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const [lines, columns] = [32, 2];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const age = noise.fractal(u, v, 4, 4);
            const skin = scaleRgb([0.8, 0.66, 0.42], 0.82 + age * 0.3);
            const column = Math.floor(u * columns);
            const across = u * columns - column;
            const line = Math.floor(v * lines);
            const up = v * lines - line;
            const inColumn = across > 0.09 && across < 0.91;
            const ends = hashUnit(seed, line, column, 1) < 0.14 ? 0.2 + hashUnit(seed, line, column, 2) * 0.5 : 0.91;
            // Letters, and the gaps between words, both by the place along the line.
            const letter = Math.floor(across * 74);
            const isGap = hashUnit(seed, letter, line * 2 + column, 3) < 0.17;
            const lean = (across * 74 - letter + (up - 0.5) * 0.35 + 1) % 1;
            const kind = hashUnit(seed, letter, line * 2 + column, 4);
            const tall = kind > 0.8 ? 0.16 : 0.34;
            const stem = Math.abs(lean - 0.32) < 0.13 && up > tall && up < 0.74;
            const bowl =
                kind < 0.62 && Math.abs(Math.hypot((lean - 0.5) * 1.1, (up - 0.55) * 1.5) - 0.27) < 0.075 && up > 0.3;
            const isInk = inColumn && across < ends && !isGap && (stem || bowl);
            const isRed = letter === 6 && hashUnit(seed, line, column, 5) < 0.2;
            const ink = isRed ? ([0.5, 0.1, 0.06] as const) : ([0.17, 0.1, 0.06] as const);
            const fade = 0.72 + noise.sample(u, v, 24) * 0.28;
            writeRgb(texel.color, isInk ? mixRgb(skin, [...ink], fade) : skin);
            texel.relief = 0.5 + age * 0.3;
            texel.roughness = 0.85;
        })
        .toTextureSet(0.5);
};

/** The sun's face: bright cells crowded together with darker seams between them, and a few cooler patches. */
export const sunGranulesTexture = (seed: number, size = 1024): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const cells = Math.abs(noise.fractal(u, v, 46, 2) - 0.5) * 2;
                const cool = smoothstep(0.62, 0.74, noise.fractal(u, v, 7, 4));
                const heat = 0.3 + smoothstep(0, 0.35, cells) * 0.42 - cool * 0.42;
                writeRgb(texel.color, mixRgb([0.75, 0.2, 0.04], [1, 0.9, 0.62], Math.max(0, heat)));
            })
            .colorImage(),
    };
};
