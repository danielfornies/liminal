import { describe, expect, it } from 'vitest';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { worldGroundHeight, worldLandWater } from '../terrain';
import { build } from './archetypeChecks';

const seed = 22;
const size = worldConfig.chunkSize;
const layout = new WorldLayout(seed, emptySave(), { zone: 'swamp' });

const terrainOf = (x: number, z: number, of = layout) => {
    const info = of.commitInfo({ x, z });
    return {
        ground: info.ground,
        seed: of.seed,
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

    it('run into other land without a ledge, however far one lies over the other', () => {
        for (const seed of [4, 5]) {
            const steps = [{ zone: 'forest' }, { zone: 'swamp' }, { zone: 'field' }] as const;
            const walked = new WorldLayout(seed, { ...emptySave(), steps: [...steps] });
            let here: ChunkCoordinates = { x: 0, z: 0 };
            const rooms: ChunkCoordinates[] = [];
            while (!walked.isExit(here)) {
                walked.dreamAhead(here);
                if (walked.commitInfo(here).ground?.mire.some((share) => share > 0))
                    rooms.push(here, ...sides.map((side) => neighborOf(here, side)));
                const side = walked.wayOn(here);
                if (!side) break;

                here = neighborOf(here, side);
            }
            const ledges = rooms
                .filter((room) => walked.zoneOf(room) === 'swamp')
                .flatMap(({ x, z }) => {
                    const { ground, ...terrain } = terrainOf(x, z, walked);
                    // The banks heaped on it may be as steep as they like.
                    const bare = { ...terrain, ground: ground && { ...ground, banks: [] } };
                    const heightAt = (index: number) =>
                        worldGroundHeight(bare, [x * size + (index % 81) / 5, z * size + Math.floor(index / 81)]);
                    return Array.from({ length: 81 * size }, (_, index) =>
                        index % 81 ? Math.abs(heightAt(index) - heightAt(index - 1)) : 0,
                    );
                });
            expect(ledges.length).toBeGreaterThan(0);
            expect(Math.max(...ledges), `seed ${seed}`).toBeLessThan(worldConfig.maximumStep);
        }
    });

    it('have banks anyone walks over, but for the sheer ones, which stand higher than anyone and hold', () => {
        const info = layout.commitInfo({ x: 0, z: 0 });
        const swamp = { ...info.record, archetype: 'openMire' } as const;
        const edge = { ...info.edges.n, neighbor: swamp, shape: { kind: 'wall' } } as const;
        const wallsWith = (isSheer: boolean) => {
            const edges = { ...info.edges, n: { ...edge, ...(isSheer ? { isSheer } : { isSheer: undefined }) } };
            const { colliders } = build({ ...info, record: swamp, edges } as typeof info).contents();
            return colliders.filter((collider) => collider.shape === 'box' && collider.wall && collider.z1 < 2);
        };
        expect(wallsWith(false)).toEqual([]);
        expect(wallsWith(true).length).toBe(1);
    });
});
