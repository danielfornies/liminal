import { describe, expect, it } from 'vitest';
import { drawOrder } from '../drawOrder';

const wall = { id: 1, alphaTest: 0, alphaToCoverage: false };
const floor = { id: 2, alphaTest: 0, alphaToCoverage: false };
const leaf = { id: 0, alphaTest: 0.5, alphaToCoverage: true };

const drawn = (name: string, material: typeof wall, z: number, renderOrder = 0) => ({
    name,
    groupOrder: 0,
    renderOrder,
    z,
    id: 0,
    material,
});

describe('drawOrder', () => {
    it('draws leaves last, near bands first, and one material after another within a band', () => {
        const things = [
            drawn('near leaf', leaf, 2),
            drawn('far wall', wall, 90),
            drawn('floor further on', floor, 9),
            drawn('wall further on', wall, 12),
            drawn('floor underfoot', floor, 1),
            drawn('wall beside', wall, 3),
        ];
        expect(things.sort(drawOrder).map(({ name }) => name)).toEqual([
            'wall beside',
            'wall further on',
            'floor underfoot',
            'floor further on',
            'far wall',
            'near leaf',
        ]);
    });

    it('keeps an order given by hand over everything else', () => {
        const things = [drawn('sky', wall, 0, 1000), drawn('leaf', leaf, 80), drawn('sea', floor, 200, -10)];
        expect(things.sort(drawOrder).map(({ name }) => name)).toEqual(['sea', 'leaf', 'sky']);
    });
});
