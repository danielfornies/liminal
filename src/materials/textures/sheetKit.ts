import { SeededRandom } from '../../shared/random';
import type { Canvas2D, Painter } from './paintingKit';
import { type Texel, TexelCanvas, type TextureSet } from './TexelCanvas';

/** Paints `painter` on a canvas of its own from `seed` and hands the canvas back to paint on or read. */
export const paintedCanvas = (seed: number, columns: number, rows: number, painter: Painter): Canvas2D => {
    const context = new OffscreenCanvas(columns, rows).getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('2D canvas unavailable');

    painter(context, new SeededRandom(seed), columns, rows);
    return context;
};

/** Paints each cell of a grid on a canvas of its own size, so that nothing painted runs into the next. */
export const inCells = (
    context: Canvas2D,
    { x, y, width, height, columns }: { x: number; y: number; width: number; height: number; columns: number },
    painters: readonly ((context: Canvas2D, width: number, height: number) => void)[],
): void => {
    for (const [index, paint] of painters.entries()) {
        context.save();
        context.beginPath();
        context.translate(x + (index % columns) * width, y + Math.floor(index / columns) * height);
        context.rect(0, 0, width, height);
        context.clip();
        paint(context, width, height);
        context.restore();
    }
};

/** Draws what is on `context` over itself again, blurred by about `radius` pixels: shrunk and spread out again. */
export const soften = (context: Canvas2D, radius: number): void => {
    const { width, height } = context.canvas;
    const small = new OffscreenCanvas(Math.max(1, width / radius), Math.max(1, height / radius));
    const shrunk = small.getContext('2d');
    if (!shrunk) throw new Error('2D canvas unavailable');

    shrunk.imageSmoothingQuality = 'high';
    shrunk.drawImage(context.canvas, 0, 0, small.width, small.height);
    context.clearRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(small, 0, 0, width, height);
};

/**
 * What was painted, as a texture: `finish` gives each texel its relief and roughness once its colour and
 * alpha are read. Where nothing was painted, the colour of what lies near is laid under it, so a cut-out
 * edge never turns dark in the distance.
 */
export const sheetTexture = (
    context: Canvas2D,
    finish: (texel: Texel, column: number, row: number) => void,
    normalStrength: number,
): TextureSet => {
    const { width: columns, height: rows } = context.canvas;
    const pixels = context.getImageData(0, 0, columns, rows).data;
    const under = paintedCanvas(0, columns, rows, (canvas) => {
        canvas.drawImage(context.canvas, 0, 0);
        soften(canvas, 32);
    }).getImageData(0, 0, columns, rows).data;
    return new TexelCanvas(columns, rows, true)
        .paint((texel, { x, y }) => {
            const row = rows - 1 - y;
            const index = (row * columns + x) * 4;
            const source = pixels[index + 3] > 8 ? pixels : under;
            for (let channel = 0; channel < 3; channel++) texel.color[channel] = source[index + channel] / 255;
            texel.alpha = pixels[index + 3] / 255;
            finish(texel, x, row);
        })
        .toTextureSet(normalStrength);
};
