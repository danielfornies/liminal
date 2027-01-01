import { expect, test } from 'vitest';
import { channelsOf, halvedSet, maximumTextureSide, TexelCanvas, withTextureScale } from '../TexelCanvas';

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

test('a halved image gives the light of every four texels, channel by channel', () => {
    const pixels = new Uint8Array(4 * 2 * 4);
    // Two squares of four texels: the left one's reds are 0, 10, 20 and 30, and the right one is white.
    for (const [texel, red] of [0, 10, 255, 255, 20, 30, 255, 255].entries())
        pixels.set(red === 255 ? [255, 255, 255, 255] : [red, 40, 0, 255], texel * 4);
    const { map } = halvedSet({ map: { columns: 4, rows: 2, pixels, isColor: true } });
    expect([map.columns, map.rows]).toEqual([2, 1]);
    expect([...map.pixels]).toEqual([17, 40, 0, 255, 255, 255, 255, 255]);
});

test('roughness takes two channels, with its values in the green one, and is halved as such', () => {
    const set = new TexelCanvas(4, 2)
        .paint((texel, { x }) => {
            texel.roughness = x < 2 ? 0.2 : 1;
        })
        .toTextureSet(1);
    const [whole, half] = [set, halvedSet(set)].map(({ roughnessMap }) => roughnessMap);
    if (!whole || !half) throw new Error('No roughness was made');

    expect([channelsOf(whole), channelsOf(half)]).toEqual([2, 2]);
    expect([...whole.pixels.slice(0, 8)]).toEqual([0, 51, 0, 51, 0, 255, 0, 255]);
    expect([...half.pixels]).toEqual([0, 51, 0, 255]);
});

/** The reds of a flat grey surface with a groove `depth` deep across it, whose slopes the normals show as steeply as `strength`. */
const redsAcross = (depth: number, strength: number): number[] => {
    const { map } = new TexelCanvas(32)
        .paint((texel, { x }) => {
            texel.color = [0.5, 0.5, 0.5];
            texel.relief = x === 16 ? 1 - depth : 1;
        })
        .toTextureSet(strength);
    return Array.from({ length: 32 }, (_, x) => map.pixels[x * 4]);
};

test('a groove shades itself and wears pale along its edges, and the surface keeps its mean colour', () => {
    const flat = Math.round(0.5 * 255);
    const reds = redsAcross(0.4, 2);
    expect(reds[16]).toBeLessThan(flat * 0.9);
    expect(reds[15]).toBeGreaterThan(reds[0]);
    expect(Math.abs(reds.reduce((sum, red) => sum + red, 0) / reds.length - flat)).toBeLessThan(1);
});

test('only relief shades a surface', () => {
    const flat = Math.round(0.5 * 255);
    expect(new Set(redsAcross(0, 2))).toEqual(new Set([flat]));
    expect(new Set(redsAcross(0.4, 0))).toEqual(new Set([flat]));
});
