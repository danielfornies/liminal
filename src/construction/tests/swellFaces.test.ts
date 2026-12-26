import { swellAt } from '../../shared/swell';
import type { Swell } from '../../types/world';
import { cutAlongCreases } from '../swellFaces';

/** A crest across the middle of a room, bowed along it. */
const swell: Swell = {
    corner: [0, 0],
    cell: 2,
    cells: 8,
    heights: Array.from({ length: 81 }, (_, index) => {
        const [i, j] = [index % 9, Math.floor(index / 9)];
        return Math.sin((i / 8) * Math.PI) * (1 + j / 16);
    }),
};

/** A floor of two triangles from one corner of a room to the other. */
const floor = {
    positions: [1, 0, 1, 1, 0, 15, 15, 0, 15, 1, 0, 1, 15, 0, 15, 15, 0, 1],
    normals: Array.from({ length: 18 }, (_, index) => (index % 3 === 1 ? 1 : 0)),
    uvs: [1, 1, 1, 15, 15, 15, 1, 1, 15, 15, 15, 1],
};

describe('a long face cut along the creases of a slope', () => {
    const { positions, normals, uvs } = cutAlongCreases(floor, swell);
    const corners = Array.from({ length: positions.length / 3 }, (_, index) =>
        positions.slice(index * 3, index * 3 + 3),
    );
    const triangles = Array.from({ length: corners.length / 3 }, (_, index) => corners.slice(index * 3, index * 3 + 3));

    test('covers the same floor, facing the same way', () => {
        const areas = triangles.map(([a, b, c]) => ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2);
        expect(areas.reduce((sum, area) => sum + area, 0)).toBeCloseTo(14 * 14, 6);
        for (const area of areas) expect(area).toBeGreaterThan(0);
        expect(normals.length).toBe(positions.length);
    });

    test('lies flush on the slope once its corners are lifted by it', () => {
        for (const triangle of triangles) {
            const lifts = triangle.map(([x, , z]) => swellAt(swell, [x, z]));
            const middle = [0, 2].map((axis) => triangle.reduce((sum, corner) => sum + corner[axis], 0) / 3);
            const lift = lifts.reduce((sum, each) => sum + each, 0) / 3;
            expect(lift).toBeCloseTo(swellAt(swell, [middle[0], middle[1]]), 6);
        }
    });

    test('keeps its texture where it was', () => {
        corners.forEach(([x, , z], index) => {
            expect(uvs[index * 2]).toBeCloseTo(x, 6);
            expect(uvs[index * 2 + 1]).toBeCloseTo(z, 6);
        });
    });
});
