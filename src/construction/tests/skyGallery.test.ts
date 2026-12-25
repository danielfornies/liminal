import { parseSteps } from '../../design/dreamSteps';
import { hallwayConfig } from '../../design/hallways';
import { openingConfig, worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, oppositeSide, type Side, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { hangsInTheSky, raiseSkyGallery } from '../elements/skyGallery';
import { MeshBatcher } from '../MeshBatcher';
import { isAloftEdge } from '../walls';

const { chunkSize: size } = worldConfig;

/** The gallery is far from the budget of a room, and stays so: it is only looked at. */
const mostTriangles = { near: 1600, far: 260 };

const near: ChunkCoordinates[] = Array.from({ length: 9 * 9 }, (_, index) => ({
    x: (index % 9) - 6,
    z: Math.floor(index / 9) - 6,
}));

/** The home's rooms over the clouds in one world: those near where it begins, and those round its exit. */
const homeOf = (seed: number, dream: string) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(dream).steps });
    const { exit } = layout;
    if (!exit) throw new Error(`no exit in ${seed}`);
    const around = near.map(({ x, z }) => ({ x: exit.x + x + 2, z: exit.z + z + 2 }));
    const rooms = new Map([...near, ...around].map((room) => [chunkKey(room), room] as const));
    return { layout, rooms: [...rooms.values()].filter((room) => hangsInTheSky(layout.plannedInfo(room))) };
};

const homes = [homeOf(7, 'skyway'), homeOf(8, 'skyway'), homeOf(7, 'fallenSky'), homeOf(17, 'skyway,skyway,skyway')];

type Triangle = [number, number, number][];

const galleryOf = (layout: WorldLayout, room: ChunkCoordinates, isFar = false): Triangle[] => {
    const mesh = new MeshBatcher([room.x * size, room.z * size]);
    raiseSkyGallery(mesh, layout.plannedInfo(room), isFar);
    return mesh.entries().flatMap(({ positions }) =>
        Array.from({ length: positions.length / 9 }, (_, triangle) =>
            [0, 3, 6].map((corner): [number, number, number] => {
                const at = triangle * 9 + corner;
                return [positions[at], positions[at + 1], positions[at + 2]];
            }),
        ),
    );
};

/** The heights at which a line straight up through `[x, z]` meets the triangles. */
const heightsAt = (triangles: Triangle[], x: number, z: number): number[] =>
    triangles.flatMap(([a, b, c]) => {
        const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
        if (Math.abs(area) < 1e-9) return [];

        const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
        const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
        return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? [] : [a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])];
    });

/** The points of a room's floor plan the slopes over and under it are looked at from. */
const plan = Array.from({ length: 100 }, (_, index) => [0.7 + (index % 10) * 1.6, 0.6 + Math.floor(index / 10) * 1.6]);

/** The slope of the roof over a point and that of the hull under it: ribs and courses stand on the one, and none under the other. */
const slopesAt = (triangles: Triangle[], x: number, z: number) => {
    const heights = heightsAt(triangles, x, z);
    return { roof: Math.min(...heights.filter((height) => height > 3.3)), hull: Math.min(...heights) };
};

/** Whether any of a gallery stands before a door onto the dream in the middle of `side`. */
const blocksDoor = (triangles: Triangle[], side: Side): boolean => {
    const [along, across] = side === 'n' || side === 's' ? [0, 2] : [2, 0];
    const [from, to] = side === 'n' || side === 'w' ? [-2, -0.05] : [size + 0.05, size + 2];
    const { dreamDoor } = hallwayConfig;
    const door: Vec2 = [dreamDoor.along - dreamDoor.width / 2, dreamDoor.along + dreamDoor.width / 2];
    const meets = (triangle: Triangle, axis: number, [low, high]: Vec2) => {
        const values = triangle.map((corner) => corner[axis]);
        return Math.max(...values) > low && Math.min(...values) < high;
    };
    return triangles.some(
        (triangle) =>
            meets(triangle, across, [from, to]) &&
            meets(triangle, along, door) &&
            meets(triangle, 1, [0.05, openingConfig.door.height]),
    );
};

const everyRoom = homes.flatMap(({ layout, rooms }) => rooms.map((room) => ({ layout, room, name: chunkKey(room) })));

describe('the outside of the home over the clouds', () => {
    test('stands round every room of it, and no wall of the sky beside it hangs there as well', () => {
        for (const { rooms } of homes) expect(rooms.length).toBeGreaterThanOrEqual(5);
        for (const { layout, room, name } of everyRoom)
            for (const side of sides) {
                const info = layout.plannedInfo(neighborOf(room, side));
                if (!info.zone.aloft || layout.edge(edgeKey(room, side)).kind !== 'wall') continue;

                const owner = { info, isOutdoor: true, ceilingHeight: 3.2, size, groundHeight: () => 0 };
                expect(isAloftEdge(owner, oppositeSide[side]), name).toBe(true);
            }
    });

    test.each([
        ['near', false],
        ['far', true],
    ] as const)('has a roof over every room and a hull under it, seen from %s', (from, isFar) => {
        for (const { layout, room, name } of everyRoom) {
            const triangles = galleryOf(layout, room, isFar);
            expect(triangles.length, name).toBeLessThanOrEqual(mostTriangles[from]);
            for (const [x, z] of plan) {
                const { roof, hull } = slopesAt(triangles, x, z);
                expect(Number.isFinite(roof), `${name} ${x},${z}`).toBe(true);
                expect(hull, `${name} ${x},${z}`).toBeLessThan(-0.6);
            }
        }
    });

    test('has a roof and a hull that run on level from room to room', () => {
        let joints = 0;
        for (const { layout, room, name } of everyRoom)
            for (const side of ['e', 's'] as const) {
                const next = neighborOf(room, side);
                if (!hangsInTheSky(layout.plannedInfo(next))) continue;

                joints++;
                const [own, beside] = [galleryOf(layout, room), galleryOf(layout, next)];
                for (let along = 0.7; along < size; along += 0.9) {
                    const [here, there] =
                        side === 'e'
                            ? [slopesAt(own, size - 1e-4, along), slopesAt(beside, 1e-4, along)]
                            : [slopesAt(own, along, size - 1e-4), slopesAt(beside, along, 1e-4)];
                    expect(here.roof, `${name} ${side} ${along}`).toBeCloseTo(there.roof, 2);
                    expect(here.hull, `${name} ${side} ${along}`).toBeCloseTo(there.hull, 2);
                }
            }
        expect(joints).toBeGreaterThanOrEqual(homes.length * 3);
    });

    test('leaves the way to its doors clear', () => {
        const doors = everyRoom.flatMap(({ layout, room, name }) => {
            const { edges } = layout.plannedInfo(room);
            return sides
                .filter((side) => edges[side].shape.kind === 'door' && edges[side].neighbor.zone !== 'bedroom')
                .map((side) => ({ name, side, triangles: galleryOf(layout, room) }));
        });
        expect(doors.length).toBeGreaterThanOrEqual(homes.length);
        for (const { name, side, triangles } of doors) expect(blocksDoor(triangles, side), name).toBe(false);
    });
});
