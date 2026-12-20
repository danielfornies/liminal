import { worldConfig } from '../../design/worldConfig';
import { SeededRandom } from '../../shared/random';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { coverOf, fitsOnWall, hangingOf, hangWallDecor, wallDecorKinds } from '../elements/wallDecor';

/**
 * Arrangements hang things a hand's breadth apart, trusting each to stay inside the stretch of wall it
 * takes, so every kind in every form must: not over its neighbour, not under the floor, not through the wall.
 */
describe('wall decor', () => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'palace', archetype: 'salon' });

    test.each(wallDecorKinds)('%s stays inside the wall it takes', (kind) => {
        for (let seed = 1; seed <= 24; seed++) {
            const context = new ChunkContext(layout.commitInfo({ x: 2, z: 3 }));
            const random = new SeededRandom(seed);
            const hanging = { ...hangingOf(random, kind, 8, context.ceilingHeight), tilt: random.range(-0.14, 0.14) };
            expect(fitsOnWall(context, 'n', hanging)).toBe(true);
            expect(hangWallDecor(context, random, 'n', hanging)).toBe(true);

            const { along, heights } = coverOf(hanging);
            const points = context.mesh.entries().flatMap((entry) => Array.from(entry.positions));
            const [xs, ys, zs] = [0, 1, 2].map((axis) => points.filter((_, index) => index % 3 === axis));
            const near = worldConfig.wallHalfThickness;
            expect(Math.min(...xs)).toBeGreaterThanOrEqual(along[0] - 0.005);
            expect(Math.max(...xs)).toBeLessThanOrEqual(along[1] + 0.005);
            expect(Math.min(...ys)).toBeGreaterThanOrEqual(heights[0] - 0.005);
            expect(Math.max(...ys)).toBeLessThanOrEqual(heights[1] + 0.005);
            expect(Math.min(...zs)).toBeGreaterThanOrEqual(near - 0.03);
            expect(Math.max(...zs)).toBeLessThanOrEqual(near + 0.65);
        }
    });
});
