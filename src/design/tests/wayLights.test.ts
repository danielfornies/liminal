import { assembleChunk } from '../../construction/buildChunk';
import { blindSpots, sightIn } from '../../construction/elements/lightsInSight';
import { roomsUnderTest, testedAt } from '../../construction/tests/roomsUnderTest';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { burrowArchetypes } from '../archetypes/burrows';
import { gloomOf } from '../wayLights';

/** The darkest places there are, where a wing whose power has failed leaves hardly a lamp alight. */
const darkest = roomsUnderTest.filter(
    (id) => id in burrowArchetypes || ['cave', 'hell', 'catacombs', 'sewer'].includes(archetypes[id].zone),
);

describe('the way in the dark', () => {
    test.each(darkest)('a light is in sight from nearly everywhere in %s', (id) => {
        for (const seed of [3, 41, 977]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
            for (const coordinates of [
                { x: 3, z: -5 },
                { x: 11, z: 1 },
            ]) {
                const context = assembleChunk(layout.commitInfo(coordinates));
                const sight = sightIn(context);
                const share = blindSpots(sight).length / Math.max(1, sight.standings.length);
                expect(share, `${id} seed ${seed} at ${coordinates.x},${coordinates.z}`).toBeLessThan(0.05);
            }
        }
    });
});

/** Places lit by their lamps and windows, some of whose rooms would be left in gloom by lamps that failed, or too few. */
const lampLit = roomsUnderTest.filter((id) =>
    ['office', 'school', 'service', 'spa', 'furnitureStore', 'brutalist', 'hotel'].includes(archetypes[id].zone),
);

describe('a room lit by its own lamps', () => {
    test.each(lampLit)('%s has light to see by over half of its floor', (id) => {
        for (const seed of [5, 88]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
            const context = assembleChunk(layout.commitInfo(testedAt(id, { x: 2, z: 3 })));
            expect(gloomOf(context), `${id} seed ${seed}`).toBeLessThan(0.5);
        }
    });

    test.each(['lightWhirl', 'litReflection'] as const)('%s keeps the light it was made with', (id) => {
        const layout = new WorldLayout(5, emptySave(), { zone: archetypes[id].zone, archetype: id });
        expect(gloomOf(assembleChunk(layout.commitInfo({ x: 2, z: 3 })))).toBeGreaterThan(0.6);
    });
});
