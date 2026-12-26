import { describe, expect, test } from 'vitest';
import { minus, times } from '../../shared/vectors';
import { headFrame } from '../props/dreamer/frames';
import { faceStone, headStones } from '../props/dreamer/head';
import { dreamerPieces } from '../props/dreamer/pieces';
import { type DreamerPose, dreamerBody, dreamerPoses } from '../props/dreamer/poses';
import { type DreamerState, driftOf, slipsOf, wearStep } from '../props/dreamer/slips';
import { dreamerEyes, dreamerName, dreamerStatue, dreamerStone } from '../props/dreamer/statue';
import { meshStones, reachThrough, type Stone, slipped, stoneOf } from '../props/dreamer/stone';
import type { WeldedGeometry } from '../weld';

/** The most triangles the statue may take: about a quarter of what a whole chunk may. */
const mostTriangles = 40_000;

const cornersOf = ({ corners: { positions } }: WeldedGeometry): number[][] =>
    Array.from({ length: positions.length / 3 }, (_, index) => [...positions.subarray(index * 3, index * 3 + 3)]);

const statueIn = (pose: DreamerPose, state?: DreamerState) => cornersOf(dreamerStatue(pose, state));

/** The corners between two heights. */
const meshSlice = (corners: readonly number[][], [low, high]: readonly [number, number]): number[][] =>
    corners.filter(([, y]) => y > low && y < high);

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

    test('has a blank face of a few great planes, with no eyes, nose or mouth in it', () => {
        const face = faceStone(dreamerBody('waiting'));
        const { normals } = meshStones([face]);
        const facings = new Set<string>();
        for (let i = 0; i < normals.length; i += 9)
            if (normals[i + 2] > 0.8) facings.add([...normals.subarray(i, i + 3)].map((n) => n.toFixed(1)).join());
        // One convex stone has no hollow in it, and its front is too plain to draw a feature with.
        expect(facings.size).toBeLessThan(12);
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

const states = {
    'without its coat': { bare: true },
    'come apart': { wear: 1 },
    'broken every way': { wear: 1, split: 2, gone: 2 },
} as const satisfies Record<string, DreamerState>;

describe.each(Object.entries(states))('the statue %s', (_, state) => {
    test.each(mainPoses)('stands on the floor %s, whole and within its triangles', (pose) => {
        const statue = dreamerStatue(pose, state);
        const corners = cornersOf(statue);
        expect(corners.flat().every(Number.isFinite)).toBe(true);
        expect(statue.indices.length / 3).toBeLessThan(mostTriangles);
        expect(Math.abs(furthest(corners, 1, -1)[1])).toBeLessThan(0.04);
        expect(furthest(corners, 1, 1)[1]).toBeLessThan(2.12);
    });
});

describe('the statue as it changes', () => {
    /** How far the outside of its clothes reaches below the waist. */
    const widestAtThigh = (state?: DreamerState): number =>
        Math.max(...statueIn('embracing', state).map(([x, y]) => (y > 0.6 && y < 0.75 ? Math.abs(x) : 0)));

    test('has no coat over its thighs once it has put it off', () => {
        expect(widestAtThigh()).toBeGreaterThan(widestAtThigh({ bare: true }) + 0.03);
        const height = (state?: DreamerState) => furthest(statueIn('waiting', state), 1, 1)[1];
        expect(height({ bare: true })).toBeLessThan(height());
    });

    test('comes further apart in three steps, always of the same stone', () => {
        expect([0, 0.1, 0.33, 0.67, 1, 2].map(wearStep)).toEqual([0, 0, 1, 2, 3, 3]);
        expect(dreamerStatue('waiting', { wear: 0 })).toEqual(dreamerStatue('waiting'));
        const widths = [0, 0.33, 0.67, 1].map((wear) => widestAtThigh({ wear }));
        expect([...widths].sort((a, b) => a - b)).toEqual(widths);
        expect(widths[3]).toBeGreaterThan(widths[0] + 0.1);
        expect(dreamerStatue('waiting', { wear: 1 }).slot.material).toBe(dreamerStone);
    });

    test('breaks where it was hurt: its head opens when stared at, and its waist goes missing when passed by', () => {
        const height = (state?: DreamerState) => furthest(statueIn('waiting', state), 1, 1)[1];
        expect(height({ split: 1 })).toBeGreaterThan(height() + 0.02);
        expect(height({ split: 2 })).toBeGreaterThan(height({ split: 1 }) + 0.02);
        const trunkAt = (y: number, state?: DreamerState) =>
            meshSlice(statueIn('waiting', state), [y - 0.012, y + 0.012]).filter(([x]) => Math.abs(x) < 0.13).length;
        const waist = [1.1, 1.12].map((y) => trunkAt(y, { gone: 2 }));
        expect(waist).toEqual([0, 0]);
    });

    test('is drawn together by kindness, though never quite', () => {
        const mended = dreamerStatue('waiting', { mended: true });
        expect(mended).not.toEqual(dreamerStatue('waiting'));
        expect(widestAtThigh({ mended: true })).toBeLessThanOrEqual(widestAtThigh());
    });

    test('has a name of its own for every shape', () => {
        const names = [{}, { mended: true }, { wear: 1 }, { split: 1 }, { split: 2 }, { gone: 1 }, { bare: true }].map(
            (state) => dreamerName('waiting', state),
        );
        expect(new Set(names).size).toBe(names.length);
        expect(dreamerName('waiting', { wear: 0, split: 0, gone: 0, mended: false })).toBe(dreamerName('waiting'));
    });

    test.each(dreamerPoses)('would have its eyes level with nothing of its head before them %s', (pose) => {
        const body = dreamerBody(pose);
        const at = headFrame(body);
        const ahead = minus(at(0, 0, 1), at(0, 0, 0));
        for (const state of [{}, { mended: true }, { wear: 0.67 }, { wear: 1 }, { split: 2 }, { wear: 1, split: 2 }]) {
            const [right, left] = dreamerEyes(pose, state);
            expect(left[1]).toBeCloseTo(right[1], 6);
            expect(Math.hypot(left[0] - right[0], left[2] - right[2])).toBeCloseTo(0.066, 3);

            const pieces = slipsOf(body, driftOf(state)).reduce(slipped, headStones(body));
            for (const eye of [right, left])
                for (const piece of pieces)
                    expect(reachThrough(piece, times(eye, 1 / 1.03), ahead) ?? -1).toBeLessThan(0);
        }
    });

    test('keeps a hand that says something where it was, however far apart it comes', () => {
        const palm = (state?: DreamerState): number[] =>
            furthest(
                statueIn('stopping', state).filter(([x]) => x < -0.3),
                1,
                1,
            );
        expect(palm({ wear: 1 })).toEqual(palm());
        const fingertip = (state?: DreamerState): number[] => furthest(statueIn('pointing', state), 0, -1);
        expect(fingertip({ wear: 1 })).toEqual(fingertip());
    });
});

describe('a stone', () => {
    const cube = (part: Stone['part']): Stone =>
        stoneOf(
            part,
            [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): [number, number, number] => [x, y, z]))),
        );
    /** The volume its triangles close in, from outside: less than its due where any is missing or turned inwards. */
    const volumeOf = (stones: readonly Stone[]): number => {
        const { positions: p } = meshStones(stones);
        let sum = 0;
        for (let i = 0; i < p.length; i += 9)
            sum +=
                p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) -
                p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) +
                p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
        return sum / 6;
    };

    test('is closed all round, bevels and all', () => {
        expect(volumeOf([cube('trunk')])).toBeCloseTo(1, 2);
    });

    test('is cut in two and slid, and none of it lost', () => {
        const pieces = slipped([cube('trunk'), cube('legs')], {
            parts: ['trunk'],
            from: { facing: [0, 1, 0], reach: 0.4 },
            by: [0.5, 0, 0],
        });
        expect(pieces).toHaveLength(3);
        expect(volumeOf(pieces)).toBeCloseTo(2, 1);
        const { positions } = meshStones(pieces);
        expect(Math.max(...positions.filter((_, index) => index % 3 === 0))).toBeCloseTo(1.5, 1);
    });

    test('has a slab drawn out of its middle, its ends left where they were', () => {
        const pieces = slipped([cube('skirts')], {
            parts: ['skirts'],
            from: { facing: [0, 1, 0], reach: 0.3 },
            to: { facing: [0, 1, 0], reach: 0.6 },
            by: [0.2, 0, 0],
        });
        expect(pieces).toHaveLength(3);
        expect(volumeOf(pieces)).toBeCloseTo(1, 1);
    });
});

describe('a piece the statue lost', () => {
    test.each(dreamerPieces)('is on the floor, no higher than a knee or so: its %s', (piece) => {
        const drawn = dreamerStatue('waiting', { wear: 1, piece });
        const corners = cornersOf(drawn);
        expect(drawn.slot.material).toBe(dreamerStone);
        expect(corners.length).toBeGreaterThan(100);
        expect(corners.flat().every(Number.isFinite)).toBe(true);
        expect(furthest(corners, 1, -1)[1]).toBeCloseTo(0);
        expect(furthest(corners, 1, 1)[1]).toBeLessThan(0.6);
        for (const axis of [0, 2]) expect(furthest(corners, axis, 1)[axis]).toBeLessThan(0.45);
    });
});
