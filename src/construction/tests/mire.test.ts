import { describe, expect, it } from 'vitest';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { worldGroundHeight, worldLandWater } from '../terrain';

const seed = 22;
const size = worldConfig.chunkSize;
const layout = new WorldLayout(seed, emptySave(), { zone: 'swamp' });

const terrainOf = (x: number, z: number) => {
    const info = layout.commitInfo({ x, z });
    return {
        ground: info.ground,
        seed,
        origin: [x * size, z * size] satisfies Vec2,
        elevation: info.elevation,
        flatAreas: [],
    };
};

/** How deep the water stands over the mud every metre of the chunks from -2 to 1 each way: 0 where there is none. */
const depths = Array.from({ length: 64 * 64 }, (_, index) => {
    const point: Vec2 = [(index % 64) - 31.5, Math.floor(index / 64) - 31.5];
    const terrain = terrainOf(Math.floor(point[0] / size), Math.floor(point[1] / size));
    const surface = worldLandWater(terrain, point);
    return surface === undefined ? 0 : Math.max(surface - worldGroundHeight(terrain, point), 0);
});

describe('the swamps', () => {
    it('run on from chunk to chunk without a step', () => {
        const [west, east] = [terrainOf(1, 0), terrainOf(2, 0)];
        for (let z = 0; z <= size; z += 0.5) {
            const point: Vec2 = [2 * size, z];
            expect(worldGroundHeight(west, point)).toBeCloseTo(worldGroundHeight(east, point), 6);
            expect(worldLandWater(west, point)).toEqual(worldLandWater(east, point));
        }
    });

    it('are as much thick mud as water, all of it shallow enough to wade', () => {
        const wet = depths.filter((depth) => depth > 0).length / depths.length;
        expect(wet).toBeGreaterThan(0.25);
        expect(wet).toBeLessThan(0.65);
        expect(Math.max(...depths)).toBeGreaterThan(0.5);
        expect(Math.max(...depths)).toBeLessThan(1.15);
    });

    it('have no water standing over a drop', () => {
        const terrain = terrainOf(0, 0);
        const reach = 0.25;
        for (let x = reach; x < size; x += reach)
            for (let z = reach; z < size; z += reach) {
                const water = worldLandWater(terrain, [x, z]);
                const beside = worldLandWater(terrain, [x - reach, z]);
                const wet = water !== undefined && water > worldGroundHeight(terrain, [x, z]);
                if (!wet || beside === water) continue;

                expect(worldGroundHeight(terrain, [x - reach, z])).toBeGreaterThan(water - 0.05);
            }
    });
});
