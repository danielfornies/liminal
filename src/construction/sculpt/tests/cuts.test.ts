import { type Cut, cutTo, trianglesWithin } from '../cuts';
import { sphere } from '../sdf';
import { meshSolid } from '../surfaceNets';

const ball = meshSolid(sphere([0, 0, 0], 0.5), 0.05);

/** A slab through the middle of it, and the half in front. */
const cuts: readonly Cut[] = [
    { along: [0, 1, 0], from: -0.13 },
    { along: [0, -1, 0], from: -0.21 },
    { along: [0, 0, 1], from: 0 },
];

describe('a mesh cut along planes', () => {
    const { positions, normals } = cutTo(ball, cuts);

    test('keeps what lies within every one of them, cut clean along their edges', () => {
        expect(positions.length).toBeGreaterThan(0);
        expect(normals.length).toBe(positions.length);
        for (const { along, from } of cuts) {
            let nearest = Number.POSITIVE_INFINITY;
            for (let at = 0; at < positions.length; at += 3) {
                const reach = positions[at] * along[0] + positions[at + 1] * along[1] + positions[at + 2] * along[2];
                nearest = Math.min(nearest, reach - from);
            }
            expect(Math.abs(nearest)).toBeLessThan(1e-6);
        }
    });

    test('is counted without being cut', () => {
        expect(trianglesWithin(ball, cuts)).toBe(positions.length / 9);
        expect(trianglesWithin(ball, [])).toBe(ball.positions.length / 9);
    });
});
