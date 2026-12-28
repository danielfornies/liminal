import type { ArchetypeId } from '../../design/archetypes';
import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drawChunk } from '../buildChunk';
import { castsTogether } from '../casters';
import type { DrawnMesh } from '../merge';

const drawn = (id: ArchetypeId) => {
    const layout = new WorldLayout(5, emptySave(), { zone: archetypes[id].zone, archetype: id });
    return drawChunk(layout.commitInfo({ x: 2, z: 3 }), 1);
};

/** Every corner of every triangle in turn. */
const cornersIn = (indices: ArrayLike<number>, positions: Float32Array): number[] =>
    Array.from(indices).flatMap((corner) => [...positions.subarray(corner * 3, corner * 3 + 3)]);

describe("a chunk's shadows in one piece", () => {
    test.each(['stepLane', 'homeHallway', 'deadWood'] as const)(
        'are those of the faces %s draws, each told once',
        (id) => {
            const { meshes, casters } = drawn(id);
            const casting = meshes.filter(castsTogether);
            expect(casting.length).toBeGreaterThan(1);
            const faces = casting.flatMap(({ indices, corners }: DrawnMesh) => cornersIn(indices, corners.positions));
            expect(casters && cornersIn(casters.indices, casters.positions)).toEqual(faces);
            const told = casting.reduce((sum, { corners }) => sum + corners.positions.length, 0);
            expect(casters?.positions.length).toBeLessThan(told);
        },
    );

    test('leave out leaves and whatever else has holes, sways or swings', () => {
        const { meshes } = drawn('deadWood');
        for (const mesh of meshes.filter((each) => each.corners.hangs)) expect(castsTogether(mesh)).toBe(false);
        const names = meshes.filter(castsTogether).map(({ parts: [{ slot }] }) => slot.material);
        expect(names).not.toContain('leafCard');
    });
});
