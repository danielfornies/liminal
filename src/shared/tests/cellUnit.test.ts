import { cellUnit, hashUnit, latticeUnit } from '../random';

/** Cells near and far, either side of nought. */
const cells = [
    [0, 0, 0],
    [-1, 2, -3],
    [17, -240, 9001],
    [-2_000_000_011, 5, 1_999_999_999],
] as const;

describe('the hashes that build no lists', () => {
    it('throw for a cell in space what the plain hash does', () => {
        for (const [i, j, k] of cells)
            for (const draw of [1, 2, 3]) expect(cellUnit(i, j, k, draw)).toBe(hashUnit(i, j, k, draw));
    });

    it('throw for a corner of the noise what the plain hash does', () => {
        for (const [seed, i, j] of cells) expect(latticeUnit(seed, i, j)).toBe(hashUnit(seed, i, j));
    });
});
