import { steadyLight } from '../../../types/lights';
import type { Collider } from '../../../types/world';
import {
    ambientFactor,
    type BakeSource,
    bakeRow,
    blockIndex,
    blockLength,
    bounceConfig,
    fillNeutral,
    gatherBounceRow,
    lightFieldConfig,
    toFieldFixture,
} from '../bake';
import { buildOccupancy, castsLightShadow, colliderDistance, isBlocked } from '../occupancy';

/** A wall across x = 8 of a 16 m chunk, with a doorway from z = 7 to z = 9. */
const wallWithDoor: Collider[] = [
    { shape: 'box', x0: 7.9, z0: 0, x1: 8.1, z1: 7, wall: true },
    { shape: 'box', x0: 7.9, z0: 9, x1: 8.1, z1: 16, wall: true },
];

const lightAt = (out: Uint8Array, x: number, layer: number, z: number): number => {
    const value = out[blockIndex(x, layer, z) + 1] / 255;
    return value * value * lightFieldConfig.lightRange;
};

const ambientAt = (out: Uint8Array, x: number, layer: number, z: number): number =>
    (out[blockIndex(x, layer, z) + 3] / 255) * lightFieldConfig.ambientRange;

/** Bakes a chunk at the origin with one lamp at `lamp` and the given walls, with the floor bounce or without. */
const bake = (lamp: [number, number, number], colliders: Collider[], bounce = true): Uint8Array => {
    const source: BakeSource = {
        origin: [0, 0],
        floor: 0,
        fixtures: [toFieldFixture({ position: lamp, color: 0xffffff, candela: 12, behavior: steadyLight })],
        bounce: [],
        occupancy: buildOccupancy(colliders, [-16, -16], [48, 48]),
        outdoor: false,
        darkness: 0.6,
        seed: 1,
    };
    if (bounce) for (let row = 0; row < bounceConfig.samples; row++) gatherBounceRow(source, row);
    const out = new Uint8Array(blockLength());
    for (let row = 0; row < lightFieldConfig.cellsPerChunk; row++) bakeRow(source, row, out);
    return out;
};

/** The layer holding head height. */
const headLayer = Math.floor(1.5 - lightFieldConfig.bottom);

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

describe('light field bake', () => {
    test('light is brightest near the lamp and fades with distance', () => {
        const out = bake([4, 2.6, 4], []);
        expect(lightAt(out, 4, headLayer, 4)).toBeGreaterThan(lightAt(out, 10, headLayer, 4));
        expect(lightAt(out, 10, headLayer, 4)).toBeGreaterThan(lightAt(out, 15, headLayer, 15));
    });

    test('a wall shades the room behind it, and light spills through its doorway', () => {
        const out = bake([4, 2.6, 8], wallWithDoor, false);
        expect(lightAt(out, 11, headLayer, 2)).toBe(0);
        expect(lightAt(out, 11, headLayer, 8)).toBeGreaterThan(0);
        expect(ambientAt(out, 11, headLayer, 2)).toBeLessThan(ambientAt(out, 4, headLayer, 8));
    });

    test('furniture of unknown height, such as a bed, does not shade the room', () => {
        const bed: Collider[] = [{ shape: 'box', x0: 7, z0: 6, x1: 9, z1: 10 }];
        const open = bake([4, 2.6, 8], [], false);
        const furnished = bake([4, 2.6, 8], bed, false);
        expect(lightAt(furnished, 11, headLayer, 8)).toBeCloseTo(lightAt(open, 11, headLayer, 8));
    });

    test('light bouncing off the lit floor turns the corner of a doorway into the dark room beyond', () => {
        // Seen from (11, 8), the lamp hides behind the wall; the floor it lights by the doorway does not.
        const direct = bake([4, 2.6, 3], wallWithDoor, false);
        const bounced = bake([4, 2.6, 3], wallWithDoor);
        expect(lightAt(direct, 11, headLayer, 8)).toBe(0);
        expect(lightAt(bounced, 11, headLayer, 8)).toBeGreaterThan(0);
        // Deep behind the solid wall, out of sight of the doorway, it stays dark.
        expect(lightAt(bounced, 15, headLayer, 0)).toBeLessThan(lightAt(bounced, 11, headLayer, 8));
    });

    test('ambient fill drops where nothing shines indoors, far less outdoors', () => {
        expect(ambientFactor(false, 0, 0)).toBeLessThan(0.4);
        expect(ambientFactor(false, 0, 2)).toBeGreaterThan(1);
        expect(ambientFactor(true, 0, 0)).toBeGreaterThan(0.7);
    });

    test("a zone's darkness deepens the unlit places but not those under lamps", () => {
        expect(ambientFactor(false, 0, 0, 1, 0.9)).toBeLessThan(ambientFactor(false, 0, 0, 1, 0.3) / 3);
        expect(ambientFactor(true, 0, 0, 1, 0.9)).toBeLessThan(0.25);
        expect(ambientFactor(true, 0, 2, 1, 0.9)).toBeGreaterThan(0.9);
        expect(ambientFactor(false, 0, 2, 1, 0.9)).toBeCloseTo(ambientFactor(false, 0, 2, 1, 0.3), 0);
    });

    test('a neutral block has no fixture light and plain ambient fill', () => {
        const out = new Uint8Array(blockLength());
        fillNeutral(out);
        expect(lightAt(out, 3, 5, 7)).toBe(0);
        expect(ambientAt(out, 3, 5, 7)).toBeCloseTo(1, 1);
    });
});
