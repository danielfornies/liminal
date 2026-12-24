import { leafPose } from '../../shared/doorMath';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drawChunk } from '../buildChunk';
import { ChunkContext } from '../ChunkContext';
import { addPaintedDoor, addPropDoor, doorwayOnFace } from '../elements/paintedDoors';
import { addToiletStall } from '../props/guestProps';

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

    test('of a prop hang as it was left, swing out of it and shut flat', () => {
        const room = emptyRoom();
        room.mesh.withFrame({ position: [4, 4], turns: 0 }, () =>
            addPropDoor(room, doorwayOnFace([-0.4, 0.4], [0.2, 1.8], 1), { style: 'metal', stands: 0.6 }, () =>
                room.mesh.box('metalPaint', [-0.4, 0.2, 0.99], [0.4, 1.8, 1.01]),
            ),
        );
        const [door] = room.hungDoors;
        expect(door.sealed).toBeUndefined();
        expect(leafPose(door, door.leaves[0], door.initial).angle).toBeCloseTo(0.6);
        const [, tip] = leafPose(door, door.leaves[0], 1).segment;
        expect(tip[1]).toBeGreaterThan(5.6);
        const [from, to] = leafPose(door, door.leaves[0], 0).segment;
        expect(from[1]).toBeCloseTo(to[1]);
    });

    test('of a prop that has come apart are only drawn', () => {
        const [whole, frayed] = [emptyRoom(), emptyRoom()];
        addToiletStall(whole, { position: [4, 4], turns: 0, decay: 'whole' });
        addToiletStall(frayed, {
            position: [4, 4],
            turns: 0,
            decay: { kind: 'doubled', seed: 1, from: 0.2, to: 0.8, axis: 1 },
        });
        expect(whole.hungDoors).toHaveLength(1);
        expect(frayed.hungDoors).toHaveLength(0);
        expect(frayed.mesh.triangleCount).toBeGreaterThan(whole.mesh.triangleCount);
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
