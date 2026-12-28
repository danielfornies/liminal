import { worldConfig } from '../../design/worldConfig';
import { SeededRandom } from '../../shared/random';
import type { ChunkContents } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Collider, FloorRegion } from '../../types/world';
import { blocksBodyAt, chooseFloorRegion, pushOut, regionHeight, WorldPhysics } from '../WorldPhysics';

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

describe('looking along a line', () => {
    test('finds the same in the way as asking every point of every collider', () => {
        const random = new SeededRandom(5);
        const at = (): Vec2 => [random.range(0, 16), random.range(0, 16)];
        const colliderAt = ([x, z]: Vec2): Collider =>
            random.pick<Collider>([
                { shape: 'box', x0: x, z0: z, x1: x + random.range(0.1, 2), z1: z + random.range(0.1, 2) },
                { shape: 'circle', center: [x, z], radius: random.range(0.1, 0.8) },
                { shape: 'segment', from: [x, z], to: at(), radius: 0.1 },
                { shape: 'polygon', points: [[x, z], at(), at()] },
            ]);
        const found = Array.from({ length: 600 }, () => {
            const colliders = Array.from({ length: 3 }, () => colliderAt(at()));
            const chunk = { colliders } as unknown as ChunkContents;
            const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
            const [from, to] = [at(), at()];
            const points = Array.from({ length: 12 }, (_, index): Vec2 => {
                const share = index / 11;
                return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
            });
            const radius = random.pick([0.02, 0.12, 0.4]);
            const isBlocked = points.some((point) => colliders.some((each) => pushOut(point, radius, each) !== null));
            expect(physics.isAnyBlocked(points, 0, undefined, radius)).toBe(isBlocked);
            return isBlocked;
        });
        expect(new Set(found).size).toBe(2);
    });
});

describe('walking on', () => {
    const [radius, step] = [0.3, 0.06];
    /** Where a body comes to that sets out from the middle of a floor at 0 and takes `steps` along `[dx, dz]`. */
    const walk = (
        colliders: Collider[],
        from: Vec3,
        [dx, dz]: Vec2,
        steps: number,
        regions: FloorRegion[] = [],
    ): Vec3 => {
        const chunk = { colliders, floorRegions: regions, elevation: 0, ground: () => 0 } as unknown as ChunkContents;
        const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
        let at = from;
        for (let index = 0; index < steps; index++) {
            const [x, z] = physics.walkCircle(at, [at[0] + dx * step, at[2] + dz * step], radius);
            at = [x, physics.floorAt([x, z], at[1]).height, z];
        }
        return at;
    };
    /** Two walls that leave `gap` metres between them, from x = 1 on. */
    const walls = (gap: number): Collider[] => [
        { shape: 'box', x0: 1, x1: 4, z0: -2, z1: -gap / 2 },
        { shape: 'box', x0: 1, x1: 4, z0: gap / 2, z1: 2 },
    ];

    test('goes through a gap it fits, and never into one it does not', () => {
        expect(walk(walls(0.7), [0, 0, 0], [1, 0], 100)[0]).toBeGreaterThan(4);
        for (const gap of [0.2, 0.35, 0.5]) {
            const pushed = walk(walls(gap), [0, 0, 0.02], [1, 0], 100);
            expect(pushed[0], `a gap of ${gap} m`).toBeLessThan(1);
            expect(walk(walls(gap), pushed, [-1, 0], 20)[0], `out of a gap of ${gap} m`).toBeLessThan(0);
        }
    });

    test('drops off an edge onto open floor, and never into a slot too narrow to stand in', () => {
        const ledge: FloorRegion = { x0: -4, z0: -4, x1: 1, z1: 4, height: 1.2, water: false };
        const underLedge: Collider = { shape: 'box', x0: -4, z0: -4, x1: 1, z1: 4, top: 1.18 };
        const wallBeyond = (x: number): Collider => ({ shape: 'box', x0: x, z0: -4, x1: x + 1, z1: 4, top: 1.18 });
        expect(walk([underLedge], [0, 1.2, 0], [1, 0], 40, [ledge])[1]).toBe(0);
        expect(walk([underLedge, wallBeyond(1.4)], [0, 1.2, 0], [1, 0], 40, [ledge])[1]).toBe(1.2);
    });

    test('never drops into the wall round a pit, which would put it out where the pit has no floor', () => {
        const pit: FloorRegion = { x0: -4, z0: -4, x1: 1, z1: 4, height: -5, water: false };
        const lining: Collider = { shape: 'box', x0: 0.9, z0: -4, x1: 1, z1: 4, bottom: -5, top: -0.1 };
        const atRim = walk([lining], [2, 0, 0], [-1, 0], 60, [pit]);
        expect(atRim[1]).toBe(0);
        expect(walk([lining], atRim, [1, 0], 20, [pit])[0]).toBeGreaterThan(2);
        expect(walk([], [2, 0, 0], [-1, 0], 60, [pit])[1]).toBe(-5);
    });

    test('goes along the lip of a pit it may not drop into, as along a wall, and never over it', () => {
        const pit: FloorRegion = { x0: -9, z0: -9, x1: 1, z1: 9, height: -5, water: false };
        const lining: Collider = { shape: 'box', x0: 0.9, z0: -9, x1: 1, z1: 9, bottom: -5, top: -0.1 };
        const along = walk([lining], [1.5, 0, 0], [-0.7, 0.7], 80, [pit]);
        expect(along[1]).toBe(0);
        expect(along[2]).toBeGreaterThan(1.8);
        // Pushing straight at it, it stands still.
        expect(Math.abs(walk([lining], [1.5, 0, 0], [-1, 0], 80, [pit])[2])).toBeLessThan(0.05);
    });

    test('held at the narrow end of a crack, is never led along it to where it is wide enough to fall into', () => {
        // A crack that opens from a seam at z = 0 to 3 m across at z = 6.
        const outline: Vec2[] = [
            [0, 0],
            [1.5, 6],
            [-1.5, 6],
        ];
        const crack: FloorRegion = { x0: -1.5, z0: 0, x1: 1.5, z1: 6, height: -9, water: false, polygon: outline };
        const lining = outline.map(
            (from, index): Collider => ({
                shape: 'segment',
                from,
                to: outline[(index + 1) % 3],
                radius: 0.06,
                bottom: -10,
                top: -0.02,
            }),
        );
        for (const lean of [0.2, 0.5, 0.8]) {
            const at = walk(lining, [0.35, 0, 0.7], [-Math.sin(lean), Math.cos(lean)], 200, [crack]);
            expect(at[1]).toBe(0);
        }
    });

    test('goes along a bank too high to step onto, as along a wall', () => {
        const chunk = {
            colliders: [],
            floorRegions: [],
            elevation: 0,
            ground: ([x]: Vec2) => (x < 1 ? 0.6 : 0),
        } as unknown as ChunkContents;
        const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
        let at: Vec2 = [1.5, 0];
        for (let index = 0; index < 80; index++)
            at = physics.walkCircle([at[0], 0, at[1]], [at[0] - 0.7 * step, at[1] + 0.7 * step], radius);
        expect(at[0]).toBeGreaterThanOrEqual(1);
        expect(at[1]).toBeGreaterThan(1.8);
    });

    test('steps up under a ceiling it fits under, and never under one too low for it there', () => {
        const step: FloorRegion = { x0: 1, z0: -4, x1: 4, z1: 4, height: 0.3, water: false };
        const ceiling = (bottom: number): Collider => ({ shape: 'box', x0: -4, z0: -4, x1: 4, z1: 4, bottom, top: 4 });
        const under = (bottom: number) => walk([ceiling(bottom)], [0, 0, 0], [1, 0], 40, [step]);
        expect(under(worldConfig.bodyHeight + 0.4)[1]).toBe(0.3);

        const stopped = under(worldConfig.bodyHeight + 0.2);
        expect(stopped[1]).toBe(0);
        expect(stopped[0]).toBeGreaterThan(0.9);
        expect(walk([ceiling(worldConfig.bodyHeight + 0.2)], stopped, [-1, 0], 10, [step])[0]).toBeLessThan(0.5);
    });

    test('steps down under a lintel it fits under there, and never under one too low for it', () => {
        const step: FloorRegion = { x0: -4, z0: -4, x1: 1, z1: 4, height: 0.35, water: false };
        const lintel = (bottom: number): Collider => ({ shape: 'box', x0: 1.1, z0: -4, x1: 4, z1: 4, bottom, top: 4 });
        const down = (bottom: number) => walk([lintel(bottom)], [0, 0.35, 0], [1, 0], 60, [step]);
        const under = down(worldConfig.bodyHeight + 0.1);
        expect(under[0]).toBeGreaterThan(2);
        expect(under[1]).toBe(0);
        expect(down(worldConfig.bodyHeight - 0.1)[0]).toBeLessThan(0.9);

        const back = walk([lintel(worldConfig.bodyHeight + 0.1)], under, [-1, 0], 80, [step]);
        expect(back[0]).toBeLessThan(0.5);
        expect(back[1]).toBe(0.35);
    });

    test('slides along a wall, and into a corner and out again', () => {
        const corner: Collider[] = [
            { shape: 'box', x0: 1, x1: 2, z0: -4, z1: 2 },
            { shape: 'box', x0: -4, x1: 2, z0: 1, z1: 2 },
        ];
        const inCorner = walk(corner, [0, 0, -2], [0.7, 0.7], 120);
        expect(inCorner[0]).toBeCloseTo(0.7, 1);
        expect(inCorner[2]).toBeCloseTo(0.7, 1);
        expect(walk(corner, inCorner, [0, -1], 20)[2]).toBeLessThan(-0.4);
    });
});
