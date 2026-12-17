import { axisQuad, levelQuad } from '../quads';

describe('axisQuad', () => {
    test('pins the chosen axis and spans the other two', () => {
        const quad = axisQuad('x', 2, [0, 1, 3], [9, 4, 5]);
        expect(quad.every(([x]) => x === 2)).toBe(true);
        expect(quad.map(([, y, z]) => [y, z])).toEqual([
            [1, 3],
            [4, 3],
            [4, 5],
            [1, 5],
        ]);
    });

    test('levelQuad lies flat at the given height', () => {
        const quad = levelQuad({ x0: 1, z0: 2, x1: 3, z1: 4 }, 0.5);
        expect(quad.every(([, y]) => y === 0.5)).toBe(true);
        expect(quad[0]).toEqual([1, 0.5, 2]);
        expect(quad[2]).toEqual([3, 0.5, 4]);
    });
});
