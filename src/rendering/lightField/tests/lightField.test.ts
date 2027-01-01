import type { BatchedGeometry } from '../../../construction/MeshBatcher';
import { finished } from '../../../shared/steps';
import type { Vec3 } from '../../../types/geometry';
import { steadyLight } from '../../../types/lights';
import type { Collider } from '../../../types/world';
import {
    ambientFactor,
    type BakeSource,
    bakeChunk,
    blockIndex,
    blockLength,
    bounceConfig,
    bouncesAgain,
    fillNeutral,
    gatherBounce,
    lightFieldConfig,
    lowestCell,
    lowestLayer,
    patchesNear,
    sendingKey,
    skyShare,
    toFieldFixture,
    wayBytes,
} from '../bake';
import { buildOccupancy, castsLightShadow, colliderDistance, isBlocked } from '../occupancy';
import { packBake, packingCapacity, squaresAcross } from '../packing';
import { surfaceConfig, surfacePatches } from '../surfaces';

/** A wall across x = 8 of a 16 m chunk, with a doorway from z = 7 to z = 9. */
const wallWithDoor: Collider[] = [
    { shape: 'box', x0: 7.9, z0: 0, x1: 8.1, z1: 7, wall: true },
    { shape: 'box', x0: 7.9, z0: 9, x1: 8.1, z1: 16, wall: true },
];

/** One channel of the fixture light baked into a cell: 0 red, 1 green, 2 blue. */
const lightAt = (out: Uint8Array, x: number, layer: number, z: number, channel = 1): number => {
    const value = out[blockIndex(x, layer, z) + channel] / 255;
    return value * value * lightFieldConfig.lightRange;
};

const ambientAt = (out: Uint8Array, x: number, layer: number, z: number): number =>
    (out[blockIndex(x, layer, z) + 3] / 255) * lightFieldConfig.ambientRange;

/** The way a cell's light comes from, each way from -1 to 1. */
const wayAt = (out: Uint8Array, x: number, layer: number, z: number): Vec3 => {
    const from = blockIndex(x, layer, z) + 4;
    const [wayX, wayY, wayZ] = out.subarray(from, from + 3);
    return [wayX, wayY, wayZ].map((byte) => (byte - wayBytes.middle) / wayBytes.span) as Vec3;
};

/** A quad of one material from its four corners in turn, as two triangles facing `normal`. */
const quad = (corners: Vec3[], normal: Vec3): BatchedGeometry => ({
    slot: { material: 'carpet' },
    positions: new Float32Array([0, 1, 2, 0, 2, 3].flatMap((corner) => corners[corner])),
    normals: new Float32Array(Array.from({ length: 6 }, () => normal).flat()),
    uvs: new Float32Array(12),
});

/** A level floor over the chunk at the origin and its neighbours. */
const floor = quad(
    [
        [-16, 0, -16],
        [-16, 0, 32],
        [32, 0, 32],
        [32, 0, -16],
    ],
    [0, 1, 0],
);

const grey = { r: 0.5, g: 0.5, b: 0.5 };

/** Bakes a chunk at the origin with one lamp at `lamp`, the given walls and the given surfaces of `color`. */
const bake = (
    lamp: [number, number, number],
    colliders: Collider[],
    surfaces: BatchedGeometry[] = [floor],
    color = grey,
): Uint8Array =>
    bakeChunk({
        origin: [0, 0],
        floor: 0,
        fixtures: [toFieldFixture({ position: lamp, color: 0xffffff, candela: 12, behavior: steadyLight })],
        surfaces: patchesNear(
            surfacePatches(surfaces, () => color, [0, 0], 0),
            [0, 0],
            0,
        ),
        occupancy: buildOccupancy(
            colliders.filter((collider) => castsLightShadow(collider)),
            [-16, -16],
            [48, 48],
        ),
        outdoor: false,
        darkness: new Float32Array(lightFieldConfig.cellsPerChunk ** 2).fill(0.6),
        seed: 1,
    });

/** The layer holding head height. */
const headLayer = Math.floor(1.5 - lightFieldConfig.bottom);

describe('the heights of the field', () => {
    test('chunks whose floors lie at different heights hold the same height of the world in the same layer', () => {
        const { layers } = lightFieldConfig;
        const layerAt = (floor: number, height: number) =>
            (lowestLayer(floor) + Math.floor(height) - Math.floor(lowestCell(floor))) % layers;
        for (const height of [-41, -30, 0, 3]) expect(layerAt(-34.7, height - 0.3)).toBe(layerAt(-44.2, height - 0.3));
        expect(layerAt(0, 2)).toBe(layerAt(4.5, 2));
    });
});

describe('occupancy', () => {
    test('walls and grounded solids known to be head-high cast light shadows, furniture does not', () => {
        expect(castsLightShadow({ shape: 'box', x0: 0, z0: 0, x1: 4, z1: 0.2, wall: true })).toBe(true);
        expect(castsLightShadow({ shape: 'circle', center: [0, 0], radius: 0.3, top: 3 })).toBe(true);
        expect(castsLightShadow({ shape: 'circle', center: [0, 0], radius: 0.3 })).toBe(false);
        expect(castsLightShadow({ shape: 'circle', center: [0, 0], radius: 0.3, top: 1 })).toBe(false);
        expect(castsLightShadow({ shape: 'circle', center: [0, 0], radius: 0.3, bottom: 4, top: 7 })).toBe(false);
    });

    test('distances to each shape', () => {
        expect(colliderDistance({ shape: 'box', x0: 0, z0: 0, x1: 1, z1: 1 }, [2, 0.5])).toBeCloseTo(1);
        expect(colliderDistance({ shape: 'circle', center: [0, 0], radius: 1 }, [3, 0])).toBeCloseTo(2);
        expect(colliderDistance({ shape: 'segment', from: [0, 0], to: [4, 0], radius: 0.5 }, [2, 2])).toBeCloseTo(1.5);
        const square: Collider = {
            shape: 'polygon',
            points: [
                [0, 0],
                [2, 0],
                [2, 2],
                [0, 2],
            ],
        };
        expect(colliderDistance(square, [1, 1])).toBe(0);
        expect(colliderDistance(square, [3, 1])).toBeCloseTo(1);
    });

    test('a thin wall blocks the way through it, but not through its doorway', () => {
        const occupancy = buildOccupancy(wallWithDoor, [0, 0], [16, 16]);
        expect(isBlocked(occupancy, [4, 3], [12, 3], 0.7)).toBe(true);
        expect(isBlocked(occupancy, [4, 8], [12, 8], 0.7)).toBe(false);
        expect(isBlocked(occupancy, [4, 3], [6, 12], 0.7)).toBe(false);
    });

    test('the ends of a ray are ignored, so lamps on walls still shine', () => {
        const occupancy = buildOccupancy(wallWithDoor, [0, 0], [16, 16]);
        expect(isBlocked(occupancy, [4, 3], [7.8, 3], 0.7)).toBe(false);
    });
});

describe('surface patches', () => {
    test('a floor is cut into patches of its area and colour, all looking up', () => {
        const patches = surfacePatches([floor], () => ({ r: 0.2, g: 0.4, b: 0.6 }), [0, 0], 0);
        const { stride, cell } = surfaceConfig;
        expect(patches.length / stride).toBe((48 / cell) ** 2);
        let area = 0;
        for (let i = 0; i < patches.length; i += stride) {
            area += patches[i + 6];
            expect(patches[i + 4]).toBeCloseTo(1);
            expect(patches[i + 8]).toBeCloseTo(0.4);
        }
        expect(area).toBeCloseTo(48 * 48, 0);
    });

    test('what sends no light on, such as a lamp or glass, makes no patches', () => {
        expect(surfacePatches([floor], () => undefined, [0, 0], 0).length).toBe(0);
    });

    test('patches stand where the chunk stands in the world', () => {
        const patches = surfacePatches([floor], () => grey, [32, 64], 5);
        expect(patches[1]).toBeCloseTo(5);
        expect(Math.min(...patches.filter((_, index) => index % surfaceConfig.stride === 0))).toBeGreaterThan(16);
    });
});

describe('light field bake', () => {
    test('light is brightest near the lamp and fades with distance', () => {
        const out = bake([4, 2.6, 4], []);
        expect(lightAt(out, 4, headLayer, 4)).toBeGreaterThan(lightAt(out, 10, headLayer, 4));
        expect(lightAt(out, 10, headLayer, 4)).toBeGreaterThan(lightAt(out, 15, headLayer, 15));
    });

    test('a wall shades the room behind it, and light spills through its doorway', () => {
        const out = bake([4, 2.6, 8], wallWithDoor, []);
        expect(lightAt(out, 11, headLayer, 2)).toBe(0);
        expect(lightAt(out, 11, headLayer, 8)).toBeGreaterThan(0);
        expect(ambientAt(out, 11, headLayer, 2)).toBeLessThan(ambientAt(out, 4, headLayer, 8));
    });

    test('a cell knows which way its light comes from, and the dark comes from nowhere', () => {
        const out = bake([4, 2.4, 8], []);
        const [beside, across] = [wayAt(out, 12, headLayer, 8), wayAt(out, 4, headLayer, 14)];
        expect(beside[0]).toBeLessThan(-0.6);
        expect(Math.abs(beside[2])).toBeLessThan(0.2);
        expect(across[2]).toBeLessThan(-0.6);
        expect(wayAt(out, 4, 0, 8)[1]).toBeGreaterThan(0.3);

        const neutral = new Uint8Array(blockLength());
        fillNeutral(neutral);
        expect(wayAt(neutral, 4, headLayer, 8)).toEqual([0, 0, 0]);
    });

    test('furniture of unknown height, such as a bed, does not shade the room', () => {
        const bed: Collider[] = [{ shape: 'box', x0: 7, z0: 6, x1: 9, z1: 10 }];
        const open = bake([4, 2.6, 8], [], []);
        const furnished = bake([4, 2.6, 8], bed, []);
        expect(lightAt(furnished, 11, headLayer, 8)).toBeCloseTo(lightAt(open, 11, headLayer, 8));
    });

    test('light bouncing off the lit floor turns the corner of a doorway into the dark room beyond', () => {
        // Seen from (11, 8), the lamp hides behind the wall; the floor it lights by the doorway does not.
        const direct = bake([4, 2.6, 3], wallWithDoor, []);
        const bounced = bake([4, 2.6, 3], wallWithDoor);
        expect(lightAt(direct, 11, headLayer, 8)).toBe(0);
        expect(lightAt(bounced, 11, headLayer, 8)).toBeGreaterThan(0);
        // Deep behind the solid wall, out of sight of the doorway, it stays dark.
        expect(lightAt(bounced, 15, headLayer, 0)).toBeLessThan(lightAt(bounced, 11, headLayer, 8));
    });

    test('bounced light takes the colour of the surface it bounced off', () => {
        const red = bake([4, 2.6, 3], wallWithDoor, [floor], { r: 0.7, g: 0.1, b: 0.1 });
        const green = bake([4, 2.6, 3], wallWithDoor, [floor], { r: 0.1, g: 0.7, b: 0.1 });
        expect(lightAt(red, 11, headLayer, 8, 0)).toBeGreaterThan(lightAt(red, 11, headLayer, 8, 1) * 3);
        expect(lightAt(green, 11, headLayer, 8, 1)).toBeGreaterThan(lightAt(green, 11, headLayer, 8, 0) * 3);
    });

    test('a lit wall sends its light back into the room it faces, and none through itself', () => {
        // A wall across x = 8 with no doorway, its face towards the lamp looking −x and its back +x.
        const solid: Collider[] = [{ shape: 'box', x0: 7.9, z0: -16, x1: 8.1, z1: 32, wall: true }];
        const face = (x: number, normal: Vec3) =>
            quad(
                [
                    [x, 0, -16],
                    [x, 3, -16],
                    [x, 3, 32],
                    [x, 0, 32],
                ],
                normal,
            );
        const bare = bake([5, 2.6, 8], solid, []);
        const walled = bake([5, 2.6, 8], solid, [face(7.9, [-1, 0, 0]), face(8.1, [1, 0, 0])]);
        expect(lightAt(walled, 6, headLayer, 8)).toBeGreaterThan(lightAt(bare, 6, headLayer, 8) * 1.1);
        expect(lightAt(walled, 9, headLayer, 8)).toBe(0);
        expect(lightAt(walled, 12, headLayer, 8)).toBe(0);
    });

    test('a ceiling above a lamp hung beneath it takes in its light, a roof over it does not', () => {
        const ceiling = (normal: Vec3, height: number) =>
            quad(
                [
                    [0, height, 0],
                    [16, height, 0],
                    [16, height, 16],
                    [0, height, 16],
                ],
                normal,
            );
        const source = (surfaces: BatchedGeometry[]): BakeSource => ({
            origin: [0, 0],
            floor: 0,
            fixtures: [toFieldFixture({ position: [8, 2.6, 8], color: 0xffffff, candela: 12, behavior: steadyLight })],
            surfaces: surfacePatches(surfaces, () => grey, [0, 0], 0),
            occupancy: buildOccupancy([], [-16, -16], [48, 48]),
            outdoor: false,
            darkness: new Float32Array(lightFieldConfig.cellsPerChunk ** 2),
            seed: 1,
        });
        const sent = (surfaces: BatchedGeometry[]) =>
            finished(gatherBounce(source(surfaces))).reduce((sum, square) => sum + square.lights.length, 0);
        expect(sent([ceiling([0, -1, 0], 3)])).toBeGreaterThan(0);
        expect(sent([ceiling([0, 1, 0], 3.3)])).toBe(0);
    });

    test('ambient fill drops where nothing shines indoors, far less outdoors', () => {
        expect(ambientFactor(false, 0, 0)).toBeLessThan(0.4);
        expect(ambientFactor(true, 0, 0)).toBeGreaterThan(0.7);
    });

    test('lamps light a room themselves: hardly any of the fill no lamp makes comes with them, and none in the open', () => {
        expect(ambientFactor(false, 0, 2) - ambientFactor(false, 0, 0)).toBeLessThan(0.2);
        expect(ambientFactor(true, 0, 2)).toBe(ambientFactor(true, 0, 0));
    });

    test('light goes on from wall to wall in a bright hall, and stops at the first in a cave', () => {
        expect(bouncesAgain(false, 0.2)).toBeGreaterThan(2);
        expect(bouncesAgain(false, 0.95)).toBeCloseTo(1, 1);
        expect(bouncesAgain(true, 0)).toBe(1);
    });

    test('between walls the sky fills the floor faintly, more as the walls fall away above', () => {
        expect(skyShare(undefined, 0)).toBe(1);
        expect(skyShare(20, 0)).toBeLessThan(0.5);
        expect(skyShare(20, 10)).toBeGreaterThan(skyShare(20, 0));
        expect(skyShare(20, 30)).toBeGreaterThan(1);
    });

    test('a neutral block has no fixture light and plain ambient fill', () => {
        const out = new Uint8Array(blockLength());
        fillNeutral(out);
        expect(lightAt(out, 3, 5, 7)).toBe(0);
        expect(ambientAt(out, 3, 5, 7)).toBeCloseTo(1, 1);
    });
});

describe('packing a bake for the GPU', () => {
    const lamp = toFieldFixture({ position: [4, 2.6, 4], color: 0xffffff, candela: 12, behavior: steadyLight });
    const walls = (normal: Vec3, x: number) =>
        quad(
            [
                [x, 0, 0],
                [x, 3, 0],
                [x, 3, 16],
                [x, 0, 16],
            ],
            normal,
        );
    const source = (surfaces: BatchedGeometry[], fixtures = [lamp]): BakeSource => ({
        origin: [0, 0],
        floor: 0,
        fixtures,
        surfaces: patchesNear(
            surfacePatches(surfaces, () => grey, [0, 0], 0),
            [0, 0],
            0,
        ),
        occupancy: buildOccupancy(wallWithDoor, [-16, -16], [48, 48]),
        outdoor: false,
        darkness: new Float32Array(lightFieldConfig.cellsPerChunk ** 2),
        seed: 1,
    });

    test('every patch lands in one sending group of its square, and the groups of a square lie together', () => {
        const baked = source([floor, walls([-1, 0, 0], 7.9), walls([1, 0, 0], 8.1)]);
        const packed = packBake(baked);
        if (!packed) throw new Error('A small room packs');

        const { cell } = surfaceConfig;
        const squareOf = (x: number, z: number) =>
            Math.floor((z + 16) / cell) * squaresAcross + Math.floor((x + 16) / cell);
        let patches = 0;
        for (let group = 0; group < packed.groupCount; group++) {
            const [first, count, square] = packed.groups.subarray(group * 4, group * 4 + 3);
            const at = (patch: number) => packed.patches.subarray(patch * 12, patch * 12 + 7);
            const [, y, , , nx, ny, nz] = at(first);
            for (let patch = first; patch < first + count; patch++) {
                const [px, py, pz, , mx, my, mz] = at(patch);
                expect(squareOf(px, pz)).toBe(square);
                expect(sendingKey(py, mx, my, mz)).toBe(sendingKey(y, nx, ny, nz));
            }
            const [firstOfSquare, groupsOfSquare] = packed.squares.subarray(square * 2, square * 2 + 2);
            expect(group).toBeGreaterThanOrEqual(firstOfSquare);
            expect(group).toBeLessThan(firstOfSquare + groupsOfSquare);
            patches += count;
        }
        expect(patches).toBe(baked.surfaces.length / surfaceConfig.stride);
    });

    test('a patch carries its albedo times the share of what falls on it that it sends on', () => {
        const tile = quad(
            [
                [4, 0, 4],
                [4, 0, 5],
                [5, 0, 5],
                [5, 0, 4],
            ],
            [0, 1, 0],
        );
        const packed = packBake(source([tile]));
        expect(packed?.groupCount).toBe(1);
        expect(packed?.patches[8]).toBeCloseTo((grey.r * bounceConfig.gain) / Math.PI);
    });

    test('a neighbourhood with more fixtures than the GPU bake holds is left to the CPU', () => {
        const crowd = Array.from({ length: packingCapacity.fixtures + 1 }, () => lamp);
        expect(packBake(source([floor], crowd))).toBeUndefined();
        expect(packBake(source([floor]))).toBeDefined();
    });
});
