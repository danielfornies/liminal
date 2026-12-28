import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { chooseFloorRegion, regionHeight } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';

const { chunkSize, maximumStep } = worldConfig;

describe('the river in the narrows', () => {
    test.each([-4.7, -1.5, 1.2, 3])('leaves sand to walk down to it from a way in %f metres off its level', (rise) => {
        for (let index = 0; index < 4; index++) {
            const layout = new WorldLayout(3333, emptySave(), { zone: 'canyon', archetype: 'narrows' });
            const info = layout.commitInfo({ x: 3 + index * 2, z: -5 });
            const [x, z] = [info.coordinates.x * chunkSize, info.coordinates.z * chunkSize];
            const [ground, elevation] = [info.ground, info.record.elevation ?? 0];
            if (!ground) throw new Error('a canyon stands on open ground');

            const shape = { kind: 'wide', start: 5, end: 11 } as const;
            const anchor = { from: [x + 3.5, z] as Vec2, to: [x + 12.5, z] as Vec2, height: elevation + rise };
            const context = assembleChunk({
                ...info,
                edges: { ...info.edges, n: { ...info.edges.n, shape, level: 0, rise: 0 } },
                ground: { ...ground, anchors: [anchor] },
            });
            const { floorRegions, ground: groundAt } = context.contents();
            let feet = groundAt([x + 8, z]);
            expect(feet - elevation).toBeCloseTo(rise, 0);
            for (let depth = 0; depth < 8; depth += 0.1) {
                const point: Vec2 = [x + 8, z + depth];
                const region = chooseFloorRegion(floorRegions, point, feet, groundAt(point));
                const height = region ? regionHeight(region, point) : groundAt(point);
                expect(Math.abs(height - feet), `${index}: at ${depth.toFixed(1)} m`).toBeLessThan(maximumStep);
                feet = height;
            }
            expect(feet - elevation).toBeCloseTo(-0.34, 1);
        }
    });
});
