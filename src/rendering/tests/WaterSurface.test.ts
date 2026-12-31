import { worldConfig } from '../../design/worldConfig';
import type { FloorRegion } from '../../types/world';
import { offsetsOf, rasterizeWater, waterSurfaceConfig, waveKernel } from '../WaterSurface';

/** How the kernel answers a wave of wavenumber `[kx, kz]`, in radians a texel: as |k| would, ideally. */
const responseTo = ([kx, kz]: [number, number]): number =>
    -waveKernel.reduce(
        (sum, [a, b, weight]) =>
            sum + weight * offsetsOf(a, b).reduce((each, [x, z]) => each + Math.cos(kx * x + kz * z) - 1, 0),
        0,
    );

describe('water surface', () => {
    test('the kernel never pushes a wave on: its response is positive across the whole band, so steps stay stable', () => {
        let highest = 0;
        for (let i = 0; i <= 32; i++)
            for (let j = 0; j <= 32; j++) {
                const response = responseTo([(Math.PI * i) / 32, (Math.PI * j) / 32]);
                expect(response).toBeGreaterThanOrEqual(-1e-6);
                highest = Math.max(highest, response);
            }
        const { stepSeconds, texelMeters } = waterSurfaceConfig;
        const fastest = Math.sqrt((9.81 / texelMeters) * highest);
        expect(fastest * stepSeconds).toBeLessThan(1);
    });

    test('ripples a foot raises run as deep water waves do, whichever way they run', () => {
        // Wavelengths from 0.25 to 0.6 m, at 6 cm a texel.
        for (const wavelength of [0.25, 0.4, 0.6]) {
            const k = (2 * Math.PI * waterSurfaceConfig.texelMeters) / wavelength;
            const along = responseTo([k, 0]);
            expect(along / k).toBeGreaterThan(0.75);
            expect(along / k).toBeLessThan(1.1);
            expect(responseTo([k / Math.SQRT2, k / Math.SQRT2]) / along).toBeCloseTo(1, 1);
        }
    });

    test('maps a pool, shallower over its steps, and nothing beyond it', () => {
        const texels = 64;
        const into = new Float32Array(texels * texels * 4);
        const basin: FloorRegion = { x0: 1, z0: 1, x1: 3, z1: 2, height: -1.4, water: true };
        const step: FloorRegion = { x0: 1, z0: 1, x1: 1.5, z1: 2, height: -0.5, water: true };
        const deck: FloorRegion = { x0: 0, z0: 0, x1: 4, z1: 4, height: 0, water: false };
        const any = rasterizeWater(
            [{ coordinates: { x: 0, z: 0 }, floorRegions: [deck, basin, step], elevation: 0 }],
            [0, 0],
            texels,
            into,
        );
        expect(any).toBe(true);
        const at = (x: number, z: number) => {
            const index =
                (Math.floor(z / waterSurfaceConfig.texelMeters) * texels +
                    Math.floor(x / waterSurfaceConfig.texelMeters)) *
                4;
            return Array.from(into.subarray(index, index + 3));
        };
        const surface = worldConfig.waterLevel;
        const [deep, level, wet] = at(2.5, 1.5);
        expect(deep).toBeCloseTo(surface + 1.4, 5);
        expect(level).toBeCloseTo(surface, 5);
        expect(wet).toBe(1);
        expect(at(1.2, 1.5)[0]).toBeCloseTo(surface + 0.5, 5);
        expect(at(0.5, 0.5)).toEqual([0, 0, 0]);
        expect(
            rasterizeWater([{ coordinates: { x: 0, z: 0 }, floorRegions: [deck], elevation: 0 }], [0, 0], texels, into),
        ).toBe(false);
    });

    test('the sea in a room is level from wall to wall, sinks as it is let out, and rooms out of the window are left out', () => {
        const [texels, { texelMeters }] = [64, waterSurfaceConfig];
        const span = texels * texelMeters;
        const sea = (x: number, z: number, deep = 0.7) => ({
            coordinates: { x, z },
            floorRegions: [],
            elevation: 0,
            holdsSea: true as const,
            standingWater: {
                cells: 1,
                surface: new Float32Array(4).fill(deep),
                deep: new Float32Array(4).fill(deep),
            },
        });
        // The window lies over the corner four rooms meet in, and two more lie well out of it, either way.
        const { chunkSize } = worldConfig;
        const origin: [number, number] = [chunkSize - span / 2, chunkSize - span / 2];
        const into = new Float32Array(texels * texels * 4);
        const rooms = [sea(0, 0), sea(1, 1, 0.34), sea(-2, -2), sea(3, 3), sea(0, -3)];
        expect(rasterizeWater(rooms, origin, texels, into, 0.1)).toBe(true);
        const at = (column: number, row: number) => {
            const index = (row * texels + column) * 4;
            return Array.from(into.subarray(index, index + 3));
        };
        for (const [column, row, depth] of [
            [2, 2, 0.6],
            [30, 30, 0.6],
            [34, 34, 0.24],
            [62, 62, 0.24],
        ]) {
            const [deep, level, wet] = at(column, row);
            expect(deep).toBeCloseTo(depth, 5);
            expect(level).toBeCloseTo(depth, 5);
            expect(wet).toBe(1);
        }
        expect(at(40, 10)).toEqual([0, 0, 0]);
        expect(rasterizeWater([sea(0, 0, 0.16)], origin, texels, into, 0.18)).toBe(false);
    });
});
