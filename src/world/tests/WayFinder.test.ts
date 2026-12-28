import { describe, expect, test } from 'vitest';
import type { ChunkContents } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Collider, FloorRegion } from '../../types/world';
import { Obstacles } from '../Obstacles';
import { isWellClear, type Way, WayFinder, wayPitch } from '../WayFinder';
import { WorldPhysics } from '../WorldPhysics';

const body = { radius: 0.3, height: 1.1, climbs: 0.45 };
const wall = (x0: number, x1: number, z0: number, z1: number): Collider => ({
    shape: 'box',
    x0,
    x1,
    z0,
    z1,
    bottom: 0,
    top: 4,
});

/** The way from `from` to within half a metre of `to` in a hall with `colliders` in it. */
const wayTo = (
    from: Vec3,
    to: Vec3,
    colliders: Collider[] = [],
    { floorRegions = [] as FloorRegion[], mayGo = (_: Vec3): boolean => true, pitch = wayPitch.usual as number } = {},
): Way => {
    const chunk = { colliders, floorRegions, elevation: 0, ground: () => 0 } as unknown as ChunkContents;
    const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
    const finder = new WayFinder(
        {
            floorAt: (at, feet) => physics.floorAt(at, feet),
            obstacles: new Obstacles(() => colliders),
            mayGo: (at) => Math.abs(at[0]) < 20 && Math.abs(at[2]) < 20 && mayGo(at),
        },
        body,
        { from, aim: to, isThere: ([x, , z]) => Math.hypot(x - to[0], z - to[2]) < 0.5 },
        undefined,
        pitch,
    );
    for (;;) {
        const found = finder.advance(5);
        if (found !== 'looking') return found;
    }
};
const lengthOf = ({ places }: Way) =>
    places.slice(1).reduce((sum, [x, , z], i) => sum + Math.hypot(x - places[i][0], z - places[i][2]), 0);

describe('WayFinder', () => {
    test('goes straight where nothing stands in the way', () => {
        const way = wayTo([0, 0, 0], [6, 0, 0]);
        expect(way.arrives).toBe(true);
        expect(way.places[0]).toEqual([0, 0, 0]);
        expect(lengthOf(way)).toBeLessThan(6.2);
    });

    test('goes round by the shorter side, and never through', () => {
        const way = wayTo([0, 0, 0], [0, 0, 6], [wall(-3, 9, 2, 3)]);
        expect(way.arrives).toBe(true);
        const xs = way.places.map(([x]) => x);
        expect(Math.min(...xs)).toBeLessThan(-3.2);
        expect(Math.max(...xs)).toBeLessThan(1);
        for (const [x, , z] of way.places) expect(x > -3.29 && z > 1.71 && z < 3.29).toBe(false);
    });

    test('looking closely, goes up a bank as steep as a player can climb', () => {
        const bank = { x0: -20, x1: 20, z0: 1, z1: 4, height: 0, water: false, plane: [-1.6, 0, 1.6] } as FloorRegion;
        const top: FloorRegion = { x0: -20, x1: 20, z0: 4, z1: 20, height: 4.8, water: false };
        const heightBy = (pitch: number) =>
            wayTo([0, 0, 0], [0, 4.8, 6], [], { floorRegions: [bank, top], pitch }).places.at(-1)?.[1];
        expect(heightBy(wayPitch.usual)).toBeLessThan(1);
        expect(heightBy(wayPitch.close)).toBe(4.8);
    });

    test('goes down a slide, but never up one', () => {
        const slide = { x0: -20, x1: 20, z0: 1, z1: 4, height: 0, water: false, plane: [-0.5, 0, 0.5] } as FloorRegion;
        const top: FloorRegion = { x0: -20, x1: 20, z0: 4, z1: 20, height: 1.5, water: false };
        const between = (from: Vec3, to: Vec3, isSlide: boolean) => {
            const ramp: FloorRegion = isSlide ? { ...slide, slide: true } : slide;
            return wayTo(from, to, [], { floorRegions: [ramp, top] }).places.at(-1)?.[1];
        };
        expect(between([0, 0, 0], [0, 1.5, 6], false)).toBe(1.5);
        expect(between([0, 0, 0], [0, 1.5, 6], true)).toBe(0);
        expect(between([0, 1.5, 6], [0, 0, 0], true)).toBe(0);
    });

    test('someone careful keeps a step from a drop, but not from a kerb', () => {
        const floorAt =
            (height: number) =>
            ([x]: Vec2) => ({ height: x < 0 ? height : 0, surface: 0, water: false });
        expect(isWellClear(floorAt(-5), [0.2, 0, 0])).toBe(false);
        expect(isWellClear(floorAt(-5), [0.4, 0, 0])).toBe(true);
        expect(isWellClear(floorAt(-0.3), [0.2, 0, 0])).toBe(true);
    });

    test('comes as near as it can where no way leads all the way', () => {
        const pen: Vec2[] = [
            [-2, 2],
            [4, 8],
        ];
        const [[x0, x1], [z0, z1]] = pen;
        const walls = [
            wall(x0, x1, z0, z0 + 0.3),
            wall(x0, x1, z1 - 0.3, z1),
            wall(x0, x0 + 0.3, z0, z1),
            wall(x1 - 0.3, x1, z0, z1),
        ];
        const way = wayTo([0, 0, 0], [0, 0, 5.5], walls);
        expect(way.arrives).toBe(false);
        expect(way.places.at(-1)?.[2]).toBeGreaterThan(3);
        expect(way.places.at(-1)?.[2]).toBeLessThan(4);
    });

    test('takes the stairs up, and not to someone on a floor right over its head', () => {
        const flight: FloorRegion[] = [
            ...Array.from({ length: 10 }, (_, step) => ({
                x0: -1,
                x1: 1,
                z0: 9 - (step + 1) * 0.3,
                z1: 9 - step * 0.3,
                height: (step + 1) * 0.18,
                water: false,
            })),
            { x0: -8, x1: 8, z0: -8, z1: 6, height: 1.8, water: false },
        ];
        const way = wayTo([0, 0, 12], [0, 1.8, 0], [], { floorRegions: flight });
        expect(way.arrives).toBe(true);
        expect(way.places.at(-1)?.[1]).toBeCloseTo(1.8);
    });

    test('keeps out of water and out of where it may not go', () => {
        const pool: FloorRegion[] = [{ x0: -3, x1: 20, z0: 2, z1: 3, height: -0.5, water: true }];
        const round = wayTo([0, 0, 0], [0, 0, 6], [], { floorRegions: pool });
        expect(Math.min(...round.places.map(([x]) => x))).toBeLessThan(-3);
        const shut = wayTo([0, 0, 0], [0, 0, 6], [], { floorRegions: pool, mayGo: ([x]) => x > -3 });
        expect(shut.arrives).toBe(false);
    });
});
