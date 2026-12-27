import { expect, test } from 'vitest';
import { halvedSet, maximumTextureSide, TexelCanvas, withTextureScale } from '../TexelCanvas';

test('a canvas has the scaled number of texels and tells the generator its own grid', () => {
    withTextureScale(1.5, () => {
        const positions: { x: number; fx: number }[] = [];
        const canvas = new TexelCanvas(8).paint((_, { x, fx, y }) => {
            if (y === 0) positions.push({ x, fx });
        });
        expect(canvas.columns).toBe(12);
        expect(positions.map(({ x }) => x)).toEqual([0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7]);
        expect(positions[0].fx).toBeCloseTo(-1 / 6);
    });
});

test('a canvas keeps its size at detail 1, when fixed and beyond the cap', () => {
    expect(new TexelCanvas(512).columns).toBe(512);
    withTextureScale(2, () => {
        expect(new TexelCanvas(512, 512, true).columns).toBe(512);
        expect(new TexelCanvas(1024).columns).toBe(maximumTextureSide);
        expect(new TexelCanvas(256, 512).rows).toBe(maximumTextureSide);
    });
});

test('a halved image has the mean of every four texels, channel by channel', () => {
    const pixels = new Uint8Array(4 * 2 * 4);
    // Two squares of four texels: the left one's reds are 0, 10, 20 and 30, and the right one is white.
    for (const [texel, red] of [0, 10, 255, 255, 20, 30, 255, 255].entries())
        pixels.set(red === 255 ? [255, 255, 255, 255] : [red, 40, 0, 255], texel * 4);
    const { map } = halvedSet({ map: { columns: 4, rows: 2, pixels, isColor: true } });
    expect([map.columns, map.rows]).toEqual([2, 1]);
    expect([...map.pixels]).toEqual([15, 40, 0, 255, 255, 255, 255, 255]);
});
