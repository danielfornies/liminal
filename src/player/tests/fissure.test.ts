import { describe, expect, test } from 'vitest';
import { assembleChunk } from '../../construction/buildChunk';
import type { Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { WorldPhysics } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { wayOut } from '../PoolClimb';

const radius = 0.3;

describe('a crack in the ground', () => {
    test.each([
        ['forest', 'ravine'],
        ['winter', 'crevasse'],
        ['cave', 'chasm'],
        ['canyon', 'ropeGorge'],
    ] as const)('lets whoever fell into it climb out again: %s, %s', (zone, archetype) => {
        for (const seed of [3, 41, 977]) {
            const layout = new WorldLayout(seed, emptySave(), { zone, archetype });
            const context = assembleChunk(layout.commitInfo({ x: 3, z: -5 }));
            const chunk = context.contents();
            const physics = new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
            for (const { polygon, water, height } of chunk.floorRegions) {
                if (!water || !polygon) continue;

                const middle = polygon
                    .reduce(([sumX, sumZ], [x, z]): Vec2 => [sumX + x, sumZ + z], [0, 0])
                    .map((sum) => sum / polygon.length) as Vec2;
                const { surface } = physics.floorAt(middle, height);
                const climbs = Array.from({ length: 16 }, (_, way) => (way / 16) * Math.PI * 2).filter((angle) => {
                    const wish: Vec2 = [Math.cos(angle), Math.sin(angle)];
                    let at = middle;
                    for (let step = 0; step < 200; step++) {
                        const [x, z] = at;
                        if (wayOut(physics, [x, height, z], wish, { surface, radius })) return true;
                        at = physics.walkCircle([x, height, z], [x + wish[0] * 0.05, z + wish[1] * 0.05], radius);
                    }
                    return false;
                });
                expect(climbs.length, `seed ${seed}`).toBeGreaterThanOrEqual(8);
            }
        }
    });
});
