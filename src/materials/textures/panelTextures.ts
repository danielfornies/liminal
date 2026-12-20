import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** Suspended ceiling: 2 × 2 fissured mineral tiles in a white T-bar grid. One repeat spans 1.2 m. */
export const ceilingTileTexture = (seed: number, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const tilePixels = size / 2;
    const barHalf = size * 0.009;
    const tileColor: Rgb = [0.86, 0.85, 0.8];
    const barColor: Rgb = [0.9, 0.9, 0.88];
    const stainColor: Rgb = [0.72, 0.64, 0.46];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y, fx, fy }) => {
            const localX = fx % tilePixels;
            const localY = fy % tilePixels;
            const edge = Math.min(localX, tilePixels - localX, localY, tilePixels - localY);
            if (edge < barHalf) {
                writeRgb(texel.color, barColor);
                texel.relief = 1;
                texel.roughness = 0.45;
                return;
            }
            const tileIndex = hash(seed, Math.floor(fx / tilePixels), Math.floor(fy / tilePixels));
            const stainAmount = (tileIndex & 7) === 0 ? smoothstep(0.45, 0.7, noise.fractal(u, v, 3, 3)) : 0;
            const pore = hashUnit(seed, x, y) < 0.07 ? 0.82 : 1;
            writeRgb(
                texel.color,
                mixRgb(tileColor, stainColor, stainAmount),
                pore * (0.97 + noise.sample(u, v, 64) * 0.05),
            );
            texel.relief = 0.45 * smoothstep(barHalf, barHalf + 3, edge) + (pore < 1 ? -0.1 : 0);
            texel.roughness = 0.95;
        })
        .toTextureSet(2);
};

/** A bank of four painted steel locker doors, with vents, handles and chipped paint. Spans 1.6 × 2.0 m. */
export const lockerTexture = (seed: number, paint: Rgb, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const doorWidth = 1 / 4;
    const steel: Rgb = [0.62, 0.63, 0.62];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const doorU = (u % doorWidth) / doorWidth;
            const seam = doorU < 0.012 || doorU > 0.988 || v < 0.01 || v > 0.99;
            const vent = v > 0.8 && v < 0.92 && doorU > 0.25 && doorU < 0.75 && (v * 60) % 1 < 0.45;
            const handle = doorU > 0.82 && doorU < 0.88 && v > 0.47 && v < 0.57;
            const chipped = noise.fractal(u, v, 8, 4) > 0.68;
            texel.relief = seam || vent ? 0 : handle ? 1 : 0.6;
            texel.roughness = handle || chipped ? 0.35 : 0.55;
            if (seam || vent) writeRgb(texel.color, paint, 0.25);
            else if (handle || chipped) writeRgb(texel.color, steel, 0.9 + noise.sample(u, v, 64) * 0.2);
            else writeRgb(texel.color, paint, 0.94 + noise.fractal(u, v, 4, 3) * 0.1);
        })
        .toTextureSet(4);
};

/** Frosted glass with dark steel mullions, for windows that glow. */
export const windowPaneTexture = (columns: number, rows: number, size = 256): TextureSet => {
    const frame = 0.035;
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const paneU = (u * columns) % 1;
                const paneV = (v * rows) % 1;
                const mullion = Math.min(paneU, 1 - paneU) < frame || Math.min(paneV, 1 - paneV) < frame / 2;
                const outer = u < frame / 2 || u > 1 - frame / 2 || v < frame / 2 || v > 1 - frame / 2;
                writeRgb(texel.color, mullion || outer ? [0.04, 0.05, 0.05] : [0.86 + v * 0.14, 0.95 + v * 0.05, 1]);
                texel.relief = 0;
                texel.roughness = 1;
            })
            .colorImage(),
    };
};

/** Prismatic diffuser of a recessed fluorescent fixture, with its frame. */
export const diffuserTexture = (size = 128): TextureSet => ({
    map: new TexelCanvas(size, size * 2)
        .paint((texel, { u, v, x, y }) => {
            const border = Math.min(u, 1 - u, v * 2, (1 - v) * 2) < 0.06;
            const prism = (x % 6 === 0 || y % 6 === 0) && !border ? 0.9 : 1;
            writeRgb(texel.color, border ? [0.55, 0.55, 0.53] : [1, 0.99, 0.95], prism);
            texel.relief = 0;
            texel.roughness = 1;
        })
        .colorImage(),
});
