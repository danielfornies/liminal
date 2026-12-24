import { describe, expect, it } from 'vitest';
import { downlandSoil } from '../../design/downland';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { worldBrookSurface, worldGroundHeight } from '../terrain';

const seed = 22;
const size = worldConfig.chunkSize;
const layout = new WorldLayout(seed, emptySave(), { zone: 'downs' });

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

/** The middle of the chunks from -4 to 4 each way, a point every 2 m. */
const points = Array.from(
    { length: 64 * 64 },
    (_, index): Vec2 => [(index % 64) * 2 - 63, Math.floor(index / 64) * 2 - 63],
);

describe('the downs', () => {
    it('run on from chunk to chunk without a step', () => {
        const [west, east] = [terrainOf(1, 0), terrainOf(2, 0)];
        for (let z = 0; z <= size; z += 0.5) {
            const point: Vec2 = [2 * size, z];
            expect(worldGroundHeight(west, point)).toBeCloseTo(worldGroundHeight(east, point), 6);
            expect(worldBrookSurface(west, point)).toEqual(worldBrookSurface(east, point));
        }
    });

    it('have a brook shallow enough to wade, with a path to walk beside it', () => {
        const soils = points.map((point) => downlandSoil(seed, point));
        expect(soils).toContain('downsPath');
        const depths = points.flatMap((point, index) => {
            if (soils[index] !== 'brookBed') return [];

            const terrain = terrainOf(Math.floor(point[0] / size), Math.floor(point[1] / size));
            const surface = worldBrookSurface(terrain, point);
            return surface === undefined ? [] : [surface - worldGroundHeight(terrain, point)];
        });
        expect(Math.max(...depths)).toBeGreaterThan(0.3);
        expect(Math.max(...depths)).toBeLessThan(0.8);
    });
});
