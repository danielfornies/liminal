import { journeyConfig, journeyPlan, placeOf } from '../../design/journey';
import { sides } from '../../types/world';
import { neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';
import { exitSeeds } from './exitWorlds';

/** World `seed`, planned once for the tests that only read it. */
const worlds = new Map<number, WorldLayout>();
const worldOf = (seed: number): WorldLayout => {
    const world = worlds.get(seed) ?? new WorldLayout(seed, emptySave());
    worlds.set(seed, world);
    return world;
};

describe('the exit', () => {
    test.each(exitSeeds)(
        'stands at the end of the hallway home, walled off from everything else beside it (seed %i)',
        (seed) => {
            const layout = worldOf(seed);
            const exit = layout.exit;
            if (!exit) throw new Error('no exit');
            expect(layout.chunk(exit).archetype).toBe('exitDoor');
            const ways = sides.filter((side) => layout.edgesOf(exit)[side].shape.kind !== 'wall');
            expect(ways).toHaveLength(1);
            expect(layout.chunk(neighborOf(exit, ways[0])).archetype).toBe('homeHallway');
        },
    );

    // Quick after the tests above, which plan its worlds. Run by itself, it plans all of them.
    test('is most often at the far end of its journey', () => {
        let atFarEnd = 0;
        for (const seed of exitSeeds) {
            const layout = worldOf(seed);
            expect(layout.exit).toBeDefined();
            if (!layout.save.exitFrom) throw new Error('no hallway home');
            const plan = journeyPlan(seed);
            const along = placeOf(plan, layout.save.exitFrom)?.along ?? 0;
            expect(along).toBeGreaterThanOrEqual(journeyConfig.exit.elsewhereFrom * plan.length - 1);
            if (along >= plan.length - journeyConfig.exit.tipDepth - 1) atFarEnd++;
        }
        expect(atFarEnd / exitSeeds.length).toBeGreaterThan(0.65);
    }, 360_000);
});
