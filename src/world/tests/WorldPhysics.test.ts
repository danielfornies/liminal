import type { Collider, FloorRegion } from '../../types/world';
import { blocksBodyAt, chooseFloorRegion, regionHeight } from '../WorldPhysics';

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
