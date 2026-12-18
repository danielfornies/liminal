import { worldConfig } from '../../design/worldConfig';
import type { ChunkContents } from '../../types/chunk';
import type { Collider, FloorRegion } from '../../types/world';
import { blocksBodyAt, chooseFloorRegion, regionHeight, WorldPhysics } from '../WorldPhysics';

const slab = (height: number): FloorRegion => ({ x0: 0, z0: 0, x1: 4, z1: 4, height, water: false });

describe('chooseFloorRegion', () => {
    test('carries a body on a bridge, and one walking beneath it on the floor below', () => {
        const regions = [slab(-6), slab(0.02)];
        expect(chooseFloorRegion(regions, [2, 2], 0)?.height).toBe(0.02);
        expect(chooseFloorRegion(regions, [2, 2], -6)?.height).toBe(-6);
    });

    test('leaves a body under a gallery on the bare ground', () => {
        expect(chooseFloorRegion([slab(4.3)], [2, 2], 0, 0)).toBeUndefined();
        expect(chooseFloorRegion([slab(4.3)], [2, 2], 4.3, 0)?.height).toBe(4.3);
    });

    test('steps up onto a region within a step', () => {
        expect(chooseFloorRegion([slab(0.36)], [2, 2], 0, 0)?.height).toBe(0.36);
    });

    test('follows a sloped region', () => {
        const ramp: FloorRegion = { ...slab(0), plane: [0, 0.1, 0] };
        expect(regionHeight(ramp, [3, 1])).toBeCloseTo(0.3);
    });
});

describe('blocksBodyAt', () => {
    const slabCollider: Collider = { shape: 'box', x0: 0, z0: 0, x1: 4, z1: 4, bottom: 3.9, top: 4.28 };

    test('stops bodies at its own height but not those walking under or over it', () => {
        expect(blocksBodyAt(slabCollider, 0)).toBe(false);
        expect(blocksBodyAt(slabCollider, 4.3)).toBe(false);
        expect(blocksBodyAt(slabCollider, 3)).toBe(true);
    });

    test('stops everyone when it has no span', () => {
        expect(blocksBodyAt({ shape: 'circle', center: [0, 0], radius: 1 }, -10)).toBe(true);
    });
});

describe('crouching', () => {
    // The roof of a crawlway: a ceiling 1.3 m over the floor.
    const crawlRoof: Collider = { shape: 'box', x0: 0, z0: 0, x1: 4, z1: 1.2, bottom: 1.3 };
    const physics = new WorldPhysics({
        around: () => [{ colliders: [crawlRoof] } as unknown as ChunkContents],
        chunkAt: () => undefined,
    });

    test('lets a crouching body under a ceiling that stops it upright', () => {
        expect(blocksBodyAt(crawlRoof, 0)).toBe(true);
        expect(blocksBodyAt(crawlRoof, 0, worldConfig.crouch.bodyHeight)).toBe(false);
        // Wading deep enough, the body passes upright.
        expect(blocksBodyAt(crawlRoof, -0.5)).toBe(false);
    });

    test('keeps a body crouched until it is out from under the ceiling', () => {
        expect(physics.hasHeadroom([2, 0.6], 0.3, 0)).toBe(false);
        expect(physics.hasHeadroom([2, 1.6], 0.3, 0)).toBe(true);
        expect(physics.resolveCircle([2, 0.6], 0.3, 0, worldConfig.crouch.bodyHeight)).toEqual([2, 0.6]);
    });
});
