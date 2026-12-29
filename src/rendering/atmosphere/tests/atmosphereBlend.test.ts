import { zones } from '../../../design/zones';
import type { ChunkCoordinates, EdgeShape, Side, ZoneId } from '../../../types/world';
import { edgeKey } from '../../../world/chunkKeys';
import {
    AtmosphereGrid,
    type AtmosphereWorld,
    atmosphereVector,
    channels,
    type Place,
    particleChannels,
    vectorLength,
} from '../atmosphereBlend';

/** Chunks west of x = 0 are `west`, the rest `east`; every edge is `shape`, the one at x = 0 `border`. */
const world = (
    west: ZoneId | Place,
    east: ZoneId | Place,
    border: EdgeShape,
    shape: EdgeShape = { kind: 'open' },
): AtmosphereWorld => ({
    placeOf: ({ x }: ChunkCoordinates) => {
        const place = x < 0 ? west : east;
        return typeof place === 'string' ? { zone: place } : place;
    },
    edgeOf: (coordinates: ChunkCoordinates, side: Side) =>
        edgeKey(coordinates, side) === edgeKey({ x: 0, z: 0 }, 'w') ||
        edgeKey(coordinates, side) === edgeKey({ x: 0, z: 1 }, 'w') ||
        edgeKey(coordinates, side) === edgeKey({ x: 0, z: -1 }, 'w')
            ? border
            : shape,
});

const sample = (grid: AtmosphereGrid, x: number, z: number): Float32Array => {
    const out = new Float32Array(vectorLength);
    grid.blendAt(x, z, out);
    return out;
};

const fogDensity = (vector: Float32Array) => vector[channels.fogDensity];
const densityOf = (zone: ZoneId) => zones[zone].atmosphere.fog.densityPerMeter;

describe('atmosphere blend', () => {
    test('beyond the reach of other places the air is all its own zone', () => {
        const grid = new AtmosphereGrid(world('desert', 'street', { kind: 'open' }), { x: 0, z: 0 }, 2);
        const own = atmosphereVector('street');
        sample(grid, 40, 8).forEach((value, index) => expect(value).toBeCloseTo(own[index], 6));
    });

    test('a mood with hold of a place changes its air, by degrees across a border, and a place it has none of keeps its own', () => {
        const held: Place = { zone: 'desert', mood: 'eerie', hold: 1 };
        const grid = new AtmosphereGrid(world('desert', held, { kind: 'open' }), { x: 0, z: 0 }, 2);
        expect(fogDensity(sample(grid, 40, 8))).toBeGreaterThan(densityOf('desert') * 1.3);
        expect(fogDensity(sample(grid, 0.01, 8))).toBeCloseTo(fogDensity(sample(grid, -0.01, 8)), 3);
        const own = atmosphereVector('desert');
        sample(grid, -30, 8).forEach((value, index) => expect(value).toBeCloseTo(own[index], 6));
    });

    test('two open-air places melt into one another without a jump at the border', () => {
        const grid = new AtmosphereGrid(world('desert', 'street', { kind: 'open' }), { x: 0, z: 0 }, 2);
        const west = fogDensity(sample(grid, -0.01, 8));
        const east = fogDensity(sample(grid, 0.01, 8));
        expect(east).toBeCloseTo(west, 3);
        expect(east).toBeCloseTo((densityOf('desert') + densityOf('street')) / 2, 3);
        // A few metres in, the street's own air already dominates, but still carries some desert.
        const inside = fogDensity(sample(grid, 6, 8));
        expect(Math.abs(inside - densityOf('street'))).toBeLessThan(Math.abs(inside - densityOf('desert')));
        expect(inside).not.toBeCloseTo(densityOf('street'), 4);
    });

    test('a wall between rooms keeps each side to itself', () => {
        const grid = new AtmosphereGrid(
            world('office', 'nightPools', { kind: 'wall' }, { kind: 'wall' }),
            { x: 0, z: 0 },
            2,
        );
        expect(fogDensity(sample(grid, 0.3, 8))).toBeCloseTo(densityOf('nightPools'), 6);
        expect(fogDensity(sample(grid, -0.3, 8))).toBeCloseTo(densityOf('office'), 6);
    });

    test('two wings of one zone each keep the colour of their own finish', () => {
        const grid = new AtmosphereGrid(
            world({ zone: 'office', finish: 3 }, 'office', { kind: 'wall' }, { kind: 'wall' }),
            { x: 0, z: 0 },
            2,
        );
        const shade = (vector: Float32Array) => [...vector.slice(channels.shade, channels.shade + 3)];
        expect(shade(sample(grid, -8, 8))).toEqual([
            ...atmosphereVector('office', 3).slice(channels.shade, channels.shade + 3),
        ]);
        expect(shade(sample(grid, 8, 8))).toEqual([
            ...atmosphereVector('office').slice(channels.shade, channels.shade + 3),
        ]);
        expect(shade(sample(grid, -8, 8))).not.toEqual(shade(sample(grid, 8, 8)));
    });

    test('a doorway lets a little air through, only around the door', () => {
        const door: EdgeShape = { kind: 'door', start: 7, end: 9 };
        const grid = new AtmosphereGrid(world('office', 'nightPools', door, { kind: 'wall' }), { x: 0, z: 0 }, 2);
        const threshold = [sample(grid, -0.01, 8), sample(grid, 0.01, 8)].map(fogDensity);
        expect(threshold[0]).toBeCloseTo(threshold[1], 3);
        expect(fogDensity(sample(grid, 0.5, 13))).toBeCloseTo(densityOf('nightPools'), 6);
        expect(fogDensity(sample(grid, 5, 8))).toBeCloseTo(densityOf('nightPools'), 6);
    });

    test('rain and wind stay outside a wall, and only come a little way in at a door', () => {
        const rain = (vector: Float32Array) => vector[particleChannels.rain];
        const walled = new AtmosphereGrid(
            world('street', 'arcade', { kind: 'wall' }, { kind: 'wall' }),
            { x: 0, z: 0 },
            2,
        );
        expect(rain(sample(walled, -0.3, 8))).toBeCloseTo(zones.street.atmosphere.particles.rain ?? 0, 6);
        expect(rain(sample(walled, 0.3, 8))).toBe(0);
        expect(sample(walled, 0.3, 8)[channels.wind]).toBe(0);

        const door: EdgeShape = { kind: 'door', start: 7, end: 9 };
        const open = new AtmosphereGrid(world('street', 'arcade', door, { kind: 'wall' }), { x: 0, z: 0 }, 2);
        expect(rain(sample(open, 0.3, 8))).toBeGreaterThan(0);
        expect(rain(sample(open, 4, 8))).toBe(0);
    });

    test('the weather reaches all of the street, a little way in at its door, and nowhere past a wall', () => {
        const sky = (vector: Float32Array) => vector[channels.open];
        const walled = new AtmosphereGrid(
            world('street', 'arcade', { kind: 'wall' }, { kind: 'wall' }),
            { x: 0, z: 0 },
            2,
        );
        expect(sky(sample(walled, -0.3, 8))).toBe(1);
        expect(sky(sample(walled, 0.3, 8))).toBe(0);
        const door: EdgeShape = { kind: 'door', start: 7, end: 9 };
        const open = new AtmosphereGrid(world('street', 'arcade', door, { kind: 'wall' }), { x: 0, z: 0 }, 2);
        expect(sky(sample(open, 0.3, 8))).toBeGreaterThan(0);
        expect(sky(sample(open, 0.3, 8))).toBeLessThan(1);
        expect(sky(sample(open, 4, 8))).toBe(0);
    });

    test('the sun counts as nearby only where some place has one', () => {
        expect(new AtmosphereGrid(world('desert', 'office', { kind: 'wall' }), { x: 3, z: 0 }, 4).hasSunWithin(2)).toBe(
            false,
        );
        expect(new AtmosphereGrid(world('desert', 'office', { kind: 'wall' }), { x: 1, z: 0 }, 4).hasSunWithin(2)).toBe(
            true,
        );
    });

    test('a shore takes the light and the hour of the place it lies below, but keeps its own haze', () => {
        const lit = (share: number) => {
            const place: Place = { zone: 'sea', litBy: { zone: 'japaneseGarden', share } };
            return sample(new AtmosphereGrid(world(place, place, { kind: 'open' }), { x: 0, z: 0 }, 2), 8, 8);
        };
        const garden = atmosphereVector('japaneseGarden');
        const sea = atmosphereVector('sea');
        lit(0).forEach((value, channel) => {
            expect(value).toBeCloseTo(sea[channel]);
        });
        for (const channel of [channels.sun, channels.fog, channels.zenith, channels.gold, channels.hours])
            expect(lit(1)[channel]).toBeCloseTo(garden[channel]);
        for (const channel of [channels.fogDensity, channels.sea, channels.wind])
            expect(lit(1)[channel]).toBeCloseTo(sea[channel]);
    });
});
