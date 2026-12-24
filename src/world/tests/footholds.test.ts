import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../../types/geometry';
import type { Collider, FloorRegion } from '../../types/world';
import { hasRoomRound, hiddenByWalls, roomRound, roughGround, walkOut } from '../footholds';
import { chooseFloorRegion, pushOut, regionHeight } from '../WorldPhysics';

/** A floor at 0 with `colliders` on it, and `regions` laid in it. */
const ground = (colliders: Collider[], regions: FloorRegion[] = []) => ({
    isAnyBlocked: (points: readonly [number, number][], _feet: number, _height?: number, radius = 0.02) =>
        points.some((point) => colliders.some((collider) => pushOut(point, radius, collider) !== null)),
    floorAt: (point: [number, number], feet?: number) => {
        const region = chooseFloorRegion(regions, point, feet, 0);
        return { height: region ? regionHeight(region, point) : 0, water: region?.water ?? false, surface: 0 };
    },
});

const wall: Collider = { shape: 'box', x0: -5, x1: 5, z0: 4, z1: 4.2, wall: true };
const origin: Vec3 = [0, 0, 0];

describe('walkOut', () => {
    test('goes as far as a wall, or as asked', () => {
        const reach = walkOut(ground([wall]), origin, [0, 1], 10).at(-1)?.[2] ?? 0;
        expect(reach).toBeGreaterThan(3);
        expect(reach).toBeLessThan(3.7);
        expect(walkOut(ground([]), origin, [0, 1], 10).at(-1)?.[2]).toBeGreaterThan(9.5);
    });

    test('stops at water and at a stair', () => {
        const pool: FloorRegion = { x0: -5, x1: 5, z0: 3, z1: 6, height: -1, water: true };
        const landing: FloorRegion = { x0: -5, x1: 5, z0: 3, z1: 6, height: 0.4, water: false };
        for (const region of [pool, landing])
            expect(walkOut(ground([], [region]), origin, [0, 1], 10).at(-1)?.[2]).toBeLessThan(3);
    });
});

describe('hasRoomRound', () => {
    test('wants open floor all round, so a body passes on every side', () => {
        const chair: Collider = { shape: 'circle', center: [0, roomRound + 0.1], radius: 0.2 };
        expect(hasRoomRound(ground([]), origin, 2)).toBe(true);
        expect(hasRoomRound(ground([chair]), origin, 2)).toBe(false);
    });

    test('keeps back from edges and water', () => {
        const pool: FloorRegion = { x0: -5, x1: 5, z0: 1, z1: 6, height: -1, water: true };
        const drop: FloorRegion = { ...pool, water: false };
        for (const region of [pool, drop]) expect(hasRoomRound(ground([], [region]), origin, 2)).toBe(false);
    });

    test('takes a slope in the snow only where rough ground will do', () => {
        const slope = {
            ...ground([]),
            floorAt: ([x]: [number, number]) => ({ height: x * 0.3, water: false, surface: 0 }),
        };
        expect(hasRoomRound(slope, origin, 2)).toBe(false);
        expect(hasRoomRound(slope, origin, 2, roughGround)).toBe(true);
    });
});

describe('hiddenByWalls', () => {
    const eye: Vec3 = [0, 1.6, 0];
    const behind: Vec3 = [0, 0, 7];

    test('is hidden by a wall that covers all of it', () => {
        expect(hiddenByWalls([wall], eye, behind, 1.1)).toBe(true);
        expect(hiddenByWalls([wall], eye, [0, 0, 3], 1.1)).toBe(false);
    });

    test('shows through a glass partition', () => {
        expect(hiddenByWalls([{ ...wall, wall: true, showsBeyond: true }], eye, behind, 1.1)).toBe(false);
    });

    test('shows through a doorway, over a low wall and past the end of one', () => {
        const [left, right]: Collider[] = [
            { shape: 'box', x0: -5, x1: -0.4, z0: 4, z1: 4.2, wall: true },
            { shape: 'box', x0: 0.4, x1: 5, z0: 4, z1: 4.2, wall: true },
        ];
        expect(hiddenByWalls([left, right], eye, behind, 1.1)).toBe(false);
        expect(hiddenByWalls([{ ...wall, top: 1.2 }], eye, behind, 1.1)).toBe(false);
        expect(hiddenByWalls([wall], [4.5, 1.6, 0], [5.2, 0, 7], 1.1)).toBe(false);
    });

    test('takes nothing but walls for certain', () => {
        const { wall: _, ...screen } = wall;
        expect(hiddenByWalls([screen], eye, behind, 1.1)).toBe(false);
    });
});
