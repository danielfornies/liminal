import { describe, expect, test } from 'vitest';
import type { ChunkContents } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import type { Collider } from '../../types/world';
import { HeldFast, heldConfig } from '../HeldFast';
import { WorldPhysics } from '../WorldPhysics';

/** A level floor at 0 without end, with `colliders` on it. */
const ground = (colliders: Collider[]) => {
    const chunk = { colliders, floorRegions: [], elevation: 0, ground: () => 0 } as unknown as ChunkContents;
    return new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
};

/** Four walls round a square of `half` metres either way. */
const pen = (half: number): Collider[] => [
    { shape: 'box', x0: -half - 1, x1: half + 1, z0: -half - 1, z1: -half },
    { shape: 'box', x0: -half - 1, x1: half + 1, z0: half, z1: half + 1 },
    { shape: 'box', x0: -half - 1, x1: -half, z0: -half, z1: half },
    { shape: 'box', x0: half, x1: half + 1, z0: -half, z1: half },
];

/** Where a body that stays at `feet`, pushing on or not, is set down within `seconds`. */
const setDown = (held: HeldFast, feet: Vec3, seconds: number, isPushing = true): Vec3 | undefined => {
    for (let at = 0; at < seconds; at += 0.05) {
        const place = held.update(0.05, feet, isPushing);
        if (place) return place;
    }
    return undefined;
};

const inside: Vec3 = [0, 0, 0];

describe('HeldFast', () => {
    test('takes a body no way leads out for back to the last place it came by', () => {
        const held = new HeldFast(ground(pen(0.8)));
        for (const x of [-14, -10, -6]) held.update(0.05, [x, 0, 0], true);
        expect(setDown(held, inside, heldConfig.seconds + 6)).toEqual([-6, 0, 0]);
    });

    test('finds a place near by where the body came by none', () => {
        const held = new HeldFast(ground(pen(0.8)));
        const place = setDown(held, inside, heldConfig.seconds + 6);
        expect(place && Math.max(Math.abs(place[0]), Math.abs(place[2]))).toBeGreaterThan(1.8);
    });

    test('takes one out of a pit wide enough to walk about in', () => {
        const held = new HeldFast(ground(pen(2.6)));
        held.update(0.05, [-12, 0, 0], true);
        const walk = Array.from(
            { length: 1200 },
            (_, index): Vec3 => [2.2 * Math.sin(index / 20), 0, 2.2 * Math.cos(index / 20)],
        );
        const places = walk.flatMap((feet) => held.update(0.05, feet, true) ?? []);
        expect(places.slice(0, 3)).toEqual([-12, 0, 0]);
    });

    test('leaves alone whoever pushes at a wall, stands still, or can go by a gap', () => {
        const wall = pen(0.8).slice(0, 1);
        expect(setDown(new HeldFast(ground(wall)), [0, 0, -0.5], 60)).toBeUndefined();
        expect(setDown(new HeldFast(ground(pen(0.8))), inside, 60, false)).toBeUndefined();
        expect(setDown(new HeldFast(ground(pen(0.8).slice(1))), inside, 60)).toBeUndefined();
    });
});
