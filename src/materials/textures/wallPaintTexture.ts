import { typedKeys } from '../../shared/objects';
import { hashUnit } from '../../shared/random';
import { wallPaints } from '../wallSheets';
import { rgbFromHex, writeRgb } from './colors';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** The sixteen flat colours walls are painted in, a row to each on one small sheet (see `wallSheets.ts`). */
export const wallPaintTexture = (seed: number): TextureSet => {
    const colors = typedKeys(wallPaints).map((paint) => rgbFromHex(wallPaints[paint]));
    const [width, height] = [64, colors.length * 16];
    return new TexelCanvas(width, height, true)
        .paint((texel, { x, y }) => {
            writeRgb(texel.color, colors[Math.floor(y / 16)], 0.95 + hashUnit(seed, x >> 1, y >> 1) * 0.06);
            texel.roughness = 0.72;
        })
        .toTextureSet(0);
};
