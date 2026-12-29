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

type Shape = { indices: ArrayLike<number>; positions: Float32Array };

/** The longest side of each triangle, and where its corners are. */
const facesOf = ({ indices, positions }: Shape): { longest: number; corners: string }[] =>
    Array.from({ length: indices.length / 3 }, (_, face) => {
        const corners = [0, 1, 2].map((corner) => {
            const at = indices[face * 3 + corner] * 3;
            return [...positions.subarray(at, at + 3)];
        });
        const sides = corners.map((corner, index) =>
            Math.hypot(...corner.map((value, axis) => value - corners[(index + 1) % 3][axis])),
        );
        return { longest: Math.max(...sides), corners: corners.join(';') };
    });

describe("a chunk's shadows in one piece", () => {
    test.each(['stepLane', 'homeHallway', 'deadWood'] as const)(
        'are those of every wall and floor of %s, and of its small things only as finely as they show',
        (id) => {
            const { meshes, casters } = drawn(id);
            const casting = meshes.filter(castsTogether);
            expect(casting.length).toBeGreaterThan(1);
            const faces = casting.flatMap(({ indices, corners: { positions } }: DrawnMesh) =>
                facesOf({ indices, positions }),
            );
            const thrown = casters ? facesOf(casters) : [];
            const long = (all: typeof faces) =>
                all.filter(({ longest }) => longest > 0.55).map(({ corners }) => corners);
            expect(long(thrown)).toEqual(long(faces));
            expect(thrown.length).toBeLessThanOrEqual(faces.length);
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
