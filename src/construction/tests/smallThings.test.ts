import { describe, expect, test } from 'vitest';
import { SeededRandom } from '../../shared/random';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addSmallThing, smallThingReach, smallThings } from '../props/smallThings';

const info = new WorldLayout(7, emptySave(), { zone: 'office', archetype: 'cellular' }).commitInfo({ x: 3, z: -5 });

/** The most triangles a small thing has near by, and a bowl heaped with fruit. */
const most = { thing: 2200, heaped: 3500 };
const heaped: readonly string[] = ['bowl', 'fruitBowl'];

/** One thing drawn alone at the middle of an empty chunk, a metre up: its bounds there (chunk-local) and its triangles near by. */
const drawn = (thing: (typeof smallThings)[number], seed: number) => {
    const context = new ChunkContext(info);
    addSmallThing(context, { position: [8, 8], turns: 0, elevation: 1 }, thing, new SeededRandom(seed));
    let [low, reach, triangles] = [Number.POSITIVE_INFINITY, 0, 0];
    for (const { slot, positions } of context.mesh.entries()) {
        if (slot.seen?.kind !== 'beyond') triangles += positions.length / 9;
        for (let index = 0; index < positions.length; index += 3) {
            low = Math.min(low, positions[index + 1]);
            reach = Math.max(reach, Math.hypot(positions[index] - 8, positions[index + 2] - 8));
        }
    }
    return { low, reach, triangles };
};

describe('small things', () => {
    test.each(smallThings)('%s stands on its top, within its reach, cheaply', (thing) => {
        for (let seed = 1; seed <= 40; seed++) {
            const { low, reach, triangles } = drawn(thing, seed);
            expect(low).toBeGreaterThan(1 - 0.006);
            expect(reach).toBeLessThan(smallThingReach[thing] * 1.6 + 0.04);
            expect(triangles).toBeLessThan(heaped.includes(thing) ? most.heaped : most.thing);
        }
    });
});
