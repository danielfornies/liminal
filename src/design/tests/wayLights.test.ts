import { assembleChunk } from '../../construction/buildChunk';
import { blindSpots, sightIn } from '../../construction/elements/lightsInSight';
import { roomsUnderTest } from '../../construction/tests/roomsUnderTest';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { archetypes } from '../archetypes';
import { burrowArchetypes } from '../archetypes/burrows';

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
