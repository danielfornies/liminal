import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drawChunk } from '../buildChunk';
import { ChunkContext } from '../ChunkContext';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';

const emptyRoom = () =>
    new ChunkContext(new WorldLayout(3, emptySave(), { zone: 'street' }).commitInfo({ x: 0, z: 0 }));

describe('painted doors', () => {
    test('take what is drawn off the front and weigh as if it stayed', () => {
        const [painted, plain] = [emptyRoom(), emptyRoom()];
        const drawOn = (context: ChunkContext) => () => context.mesh.box('oakBeam', [2, 0, 5], [3, 2.1, 5.04]);
        painted.mesh.withFrame({ position: [4, 1], turns: 1 }, () =>
            addPaintedDoor(painted, doorwayOnFace([2, 3], [0, 2.1], 5), { style: 'oak' }, drawOn(painted)),
        );
        plain.mesh.withFrame({ position: [4, 1], turns: 1 }, drawOn(plain));
        expect(painted.mesh.layoutTriangles).toBe(plain.mesh.layoutTriangles);
        expect(painted.mesh.triangleCount).toBe(0);
        expect(plain.mesh.triangleCount).toBeGreaterThan(0);

        const [door] = painted.hungDoors;
        expect(door).toMatchObject({ sealed: true, painted: true });
        expect(door.halfWidth).toBeCloseTo(0.5);
        expect(door.normal[0]).toBeCloseTo(1);
    });

    test.each(['motel', 'garageRow', 'ironGate', 'terraces', 'boulevard', 'officeWing'] as const)(
        'hang in %s, each with a leaf to shake',
        (archetype) => {
            const layout = new WorldLayout(7, emptySave(), { archetype });
            const rooms = [0, 1, 2, 3].flatMap((x) => [0, 1, 2].map((z) => drawChunk(layout.commitInfo({ x, z }))));
            const leaves = rooms.flatMap(({ hungDoors, leaves: drawn }) =>
                hungDoors.flatMap((door, index) => (door.painted ? [{ door, drawn: drawn[index] }] : [])),
            );
            expect(leaves.length).toBeGreaterThan(0);
            for (const { door, drawn } of leaves) {
                const across = drawn.flatMap(({ meshes }) =>
                    meshes.flatMap(({ corners }) => [...corners.positions].filter((_, index) => index % 3 === 0)),
                );
                expect(Math.min(...across)).toBeGreaterThan(-0.2);
                expect(Math.max(...across)).toBeLessThan(door.halfWidth * 2 + 0.2);
            }
            const keys = rooms.flatMap(({ hungDoors }) => hungDoors.map(({ key }) => key));
            expect(new Set(keys).size).toBe(keys.length);
        },
    );
});
