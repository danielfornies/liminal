import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { PaintTable } from '../PaintTable';

const paint = { color: new Color(1, 0.5, 0.25), extra: 0, roughness: 1, grime: 0 };

describe('PaintTable', () => {
    it('gives every paint a row of its own, and a row given back to the next to ask', () => {
        const table = new PaintTable();
        const [first, second] = [table.take(paint), table.take(paint)];
        expect(second).not.toBe(first);
        table.release(first);
        expect(table.take(paint)).toBe(first);
    });

    it('refuses more paints than it has rows for', () => {
        const table = new PaintTable();
        expect(() => {
            for (let row = 0; row < 100_000; row++) table.take(paint);
        }).toThrow('paints');
    });
});
