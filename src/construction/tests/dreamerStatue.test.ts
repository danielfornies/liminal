import { describe, expect, test } from 'vitest';
import { headSolid } from '../props/dreamer/head';
import { type DreamerPose, dreamerBody, dreamerPoses } from '../props/dreamer/poses';
import { type DreamerState, dreamerStatue, dreamerStone, dreamerStoneAt } from '../props/dreamer/statue';
import { wearStep } from '../props/dreamer/wear';
import type { WeldedGeometry } from '../weld';

/** The most triangles the statue may take: about half of what a whole chunk may. */
const mostTriangles = 80_000;

const cornersOf = ({ corners: { positions } }: WeldedGeometry): number[][] =>
    Array.from({ length: positions.length / 3 }, (_, index) => [...positions.subarray(index * 3, index * 3 + 3)]);

const statueIn = (pose: DreamerPose, state?: DreamerState) => cornersOf(dreamerStatue(pose, state));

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

/** The poses told by a hand held away from the body, and those met most often. */
const mainPoses = [
    'waiting',
    'stopping',
    'looming',
    'embracing',
    'offering',
    'pointing',
    'sitting',
    'grieving',
    'unburdened',
] as const satisfies readonly DreamerPose[];

const states = { 'without its coat': { bare: true }, 'worn away': { wear: 1 } } as const satisfies Record<
    string,
    DreamerState
>;

describe.each(Object.entries(states))('the statue %s', (_, state) => {
    test.each(mainPoses)('stands on the floor %s, whole and within its triangles', (pose) => {
        const statue = dreamerStatue(pose, state);
        const corners = cornersOf(statue);
        expect(corners.flat().every(Number.isFinite)).toBe(true);
        expect(statue.indices.length / 3).toBeLessThan(mostTriangles);
        expect(Math.abs(furthest(corners, 1, -1)[1])).toBeLessThan(0.04);
    });
});

describe('the statue as it changes', () => {
    /** Whether there is stone out at its left side at the height `y`. */
    const sleeveAt = (corners: readonly number[][], y: number): boolean =>
        corners.some(([x, height]) => x > 0.2 && Math.abs(height - y) < 0.012);

    test('keeps a hanging hand joined to its sleeve where the coat has broken off above it', () => {
        const corners = statueIn('stopping', { wear: 1 });
        for (let y = 0.9; y < 1.3; y += 0.025) expect(sleeveAt(corners, y)).toBe(true);
    });

    /** How far down the outside of the thigh its clothes reach out wider than a leg. */
    const widestAtThigh = (corners: readonly number[][]): number =>
        Math.max(...corners.filter(([, y]) => y > 0.76 && y < 0.82).map(([x, , z]) => (z > 0.1 ? Math.abs(x) : 0)));

    test('has no coat over its thighs once it has put it off', () => {
        expect(widestAtThigh(statueIn('embracing'))).toBeGreaterThan(
            widestAtThigh(statueIn('embracing', { bare: true })),
        );
        const height = (state?: DreamerState) => furthest(statueIn('waiting', state), 1, 1)[1];
        expect(height({ bare: true })).toBeLessThan(height());
    });

    test('wears away in three steps, and not at all until the first', () => {
        expect([0, 0.1, 0.33, 0.67, 1, 2].map(wearStep)).toEqual([0, 0, 1, 2, 3, 3]);
        expect(dreamerStatue('waiting', { wear: 0 })).toEqual(dreamerStatue('waiting'));
        const worn = [0.33, 0.67, 1].map((wear) => dreamerStatue('waiting', { wear }).slot.material);
        expect(worn).toEqual([0.33, 0.67, 1].map((wear) => dreamerStoneAt({ wear })));
        expect(new Set([dreamerStone, ...worn]).size).toBe(4);
    });

    test('loses a forearm at the last, but never where a hand says it all', () => {
        const reach = (pose: DreamerPose, wear: number, sign: 1 | -1) => furthest(statueIn(pose, { wear }), 0, sign)[0];
        expect(reach('embracing', 0.67, 1)).toBeGreaterThan(0.7);
        expect(reach('embracing', 1, 1)).toBeLessThan(0.62);
        expect(reach('embracing', 1, -1)).toBeLessThan(-0.7);
        expect(reach('pointing', 1, -1)).toBeLessThan(-0.9);
        expect(
            Math.max(
                ...statueIn('stopping', { wear: 1 })
                    .filter(([x]) => x < -0.3)
                    .map(([, y]) => y),
            ),
        ).toBeGreaterThan(1.68);
    });
});
