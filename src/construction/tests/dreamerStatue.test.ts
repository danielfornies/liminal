import { describe, expect, test } from 'vitest';
import { headSolid } from '../props/dreamer/head';
import { type DreamerPose, dreamerBody, dreamerPoses } from '../props/dreamer/poses';
import { dreamerStatue, dreamerStone } from '../props/dreamer/statue';
import type { WeldedGeometry } from '../weld';

/** The most triangles the statue may take: about half of what a whole chunk may. */
const mostTriangles = 80_000;

const cornersOf = ({ corners: { positions } }: WeldedGeometry): number[][] =>
    Array.from({ length: positions.length / 3 }, (_, index) => [...positions.subarray(index * 3, index * 3 + 3)]);

const statueIn = (pose: DreamerPose) => cornersOf(dreamerStatue(pose));

/** The corner that lies furthest along `axis`, on the side of `sign`. */
const furthest = (corners: readonly number[][], axis: number, sign: 1 | -1): number[] =>
    corners.reduce((best, corner) => (corner[axis] * sign > best[axis] * sign ? corner : best));

describe('the statue of the dreamer', () => {
    test.each(dreamerPoses)('stands on the floor %s, whole and within its triangles', (pose) => {
        const statue = dreamerStatue(pose);
        const corners = cornersOf(statue);
        expect(statue.slot.material).toBe(dreamerStone);
        expect(corners.flat().every(Number.isFinite)).toBe(true);
        expect(statue.indices.length / 3).toBeLessThan(mostTriangles);
        expect(Math.abs(furthest(corners, 1, -1)[1])).toBeLessThan(0.03);
        expect(furthest(corners, 1, 1)[1]).toBeLessThan(2);
    });

    test('has one smooth face, with no eyes, nose or mouth in it', () => {
        const { field } = headSolid();
        /** How far forward the face stands at a height and a distance to one side. */
        const faceAt = (x: number, y: number): number => {
            let z = 0.2;
            for (let step = 0; step < 60; step++) z -= field(x, y, z) * 0.8;
            return z;
        };
        const reach = 0.012;
        for (let y = -0.06; y <= 0.03; y += 0.01)
            for (let x = -0.03; x <= 0.03; x += 0.01) {
                const around = [faceAt(x - reach, y), faceAt(x + reach, y), faceAt(x, y - reach), faceAt(x, y + reach)];
                const bulge = faceAt(x, y) - around.reduce((sum, z) => sum + z, 0) / around.length;
                // A nose or a lip would stand out by more than this, and an eye or a mouth sink in by more.
                expect(Math.abs(bulge)).toBeLessThan(0.004);
            }
    });

    test('looks back over its shoulder with its face turned past its side', () => {
        expect(dreamerBody('lookingBack').head.turn[1]).toBeGreaterThan(Math.PI / 2);
    });

    test('points level, well clear of its body', () => {
        const [x, y] = furthest(statueIn('pointing'), 0, -1);
        expect(x).toBeLessThan(-0.9);
        expect(y).toBeGreaterThan(1.4);
        expect(y).toBeLessThan(1.65);
    });

    test('holds its palm up beside its head, not in front of it', () => {
        const raised = statueIn('stopping').filter(([x, y]) => x < -0.3 && y > 1.6);
        expect(raised.length).toBeGreaterThan(100);
        expect(Math.max(...raised.map(([, y]) => y))).toBeGreaterThan(1.68);
    });
});
