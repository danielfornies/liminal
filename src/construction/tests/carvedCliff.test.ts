import { archetypes } from '../../design/archetypes';
import { legAcross } from '../../design/windingWay';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { faceOn, lane } from '../elements/carvedCliff';

/** How far over the steps no rock may come, short of the height of a head. */
const stride = { over: 0.14, under: 1.7 };

describe('the stair cut into the cliff', () => {
    test.each([3, 7])('seed %i: is clear of rock from its steps to the height of a head', (seed) => {
        const layout = new WorldLayout(seed, emptySave(), { archetype: 'carvedCliff' });
        let steps = 0;
        for (let column = 0; column < 6; column++) {
            const context = new ChunkContext(layout.commitInfo({ x: column, z: 0 }), 1);
            archetypes.carvedCliff.build(context);
            const face = faceOn(context);
            if (!face) continue;

            for (const { slot, positions } of context.mesh.entries()) {
                if (slot.material === 'carvedStone') steps += positions.length / 9;
                if (slot.material !== 'cliffRock' && slot.material !== 'cliffWet') continue;

                for (let at = 0; at < positions.length; at += 3) {
                    const [x, y, z] = [positions[at], positions[at + 1], positions[at + 2]];
                    const { along, across } = face.onFace([x, z]);
                    const leg = Array.from({ length: face.way.legs }, (_, each) => each).find(
                        (each) => Math.abs(across - legAcross(face.way, each)[0] - lane.middle) < lane.half - 0.1,
                    );
                    if (leg === undefined || Math.abs(y - face.legHeight(leg, along)) > stride.under) continue;

                    expect(y - context.groundHeight([x, z]), `${column} at ${x},${z}`).toBeLessThan(stride.over);
                }
            }
        }
        expect(steps).toBeGreaterThan(300);
    });
});
