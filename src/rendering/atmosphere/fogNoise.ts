import { DataUtils } from 'three';
import { clamp, lerp, smoothFraction } from '../../shared/math';
import { hash, latticeUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { textureLayers } from './atmosphereBlend';
import { atmosphereTexels } from './atmosphereMapConfig';

/**
 * How the fog lies, as noise that repeats every `texels` texels. It fills a layer of the map of the air of its own, since
 * whatever is seen through the haze reads that map already, and a texture more is one the lit surfaces have no room for.
 */
export const fogNoiseConfig = {
    texels: 256,
    /** Metres to a texel of the banks and billows, and of the walls. */
    fineMeters: 1.75,
    wallMeters: 7,
} as const;

/** The layer of the map of the air the fog's noise fills. */
export const fogNoiseLayer = textureLayers;

/** Metres after which the banks, and the walls, repeat, so their drift on the wind can wrap without a seam. */
export const fogPeriods = {
    fine: fogNoiseConfig.texels * fogNoiseConfig.fineMeters,
    walls: fogNoiseConfig.texels * fogNoiseConfig.wallMeters,
} as const;

/** What each channel holds: its octaves, as texels to a cell and how much of each, and the span of them spread over 0 to 1. */
const fields = [
    // Banks, tens of metres across.
    {
        octaves: [
            [16, 0.62],
            [8, 0.26],
            [4, 0.12],
        ],
        spread: [0.2, 0.8],
    },
    // Walls, a hundred metres and more across, with clear air between.
    {
        octaves: [
            [16, 0.6],
            [8, 0.27],
            [4, 0.13],
        ],
        spread: [0.33, 0.68],
    },
    // Billows low over the ground, a few metres across.
    {
        octaves: [
            [4, 0.68],
            [2, 0.32],
        ],
        spread: [0.16, 0.84],
    },
] as const satisfies readonly { octaves: readonly Vec2[]; spread: Vec2 }[];

/** Smooth noise at a texel, on a lattice of `texelsPerCell`, repeating where the tile does. */
const tiledNoise = (x: number, y: number, texelsPerCell: number, seed: number): number => {
    const cells = fogNoiseConfig.texels / texelsPerCell;
    const [column, row] = [Math.floor(x / texelsPerCell), Math.floor(y / texelsPerCell)];
    const u = smoothFraction(x / texelsPerCell - column);
    const v = smoothFraction(y / texelsPerCell - row);
    const at = (i: number, j: number) => latticeUnit(seed, (column + i) % cells, (row + j) % cells);
    return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v);
};

/** Every channel of the tile, one after the other. */
const createTile = (): Float32Array[] => {
    const { texels } = fogNoiseConfig;
    return fields.map(({ octaves, spread }, field) => {
        const values = new Float32Array(texels * texels);
        for (let y = 0; y < texels; y++)
            for (let x = 0; x < texels; x++) {
                const sum = octaves.reduce(
                    (total, [size, share], octave) =>
                        total + share * tiledNoise(x, y, size, hash('fog', field, octave) | 0),
                    0,
                );
                values[y * texels + x] = smoothFraction(clamp((sum - spread[0]) / (spread[1] - spread[0]), 0, 1));
            }
        return values;
    });
};

let tile: Float32Array[] | undefined;
const tileOf = () => {
    tile ??= createTile();
    return tile;
};

/**
 * The noise as half floats, laid out to fill its layer: the tile, and beyond its edge the start of it again, so a filtered
 * read at the edge finds what lies on the other side.
 */
export const fogNoiseTexels = (): Uint16Array => {
    const { texels } = fogNoiseConfig;
    const channels = tileOf();
    const data = new Uint16Array(atmosphereTexels * atmosphereTexels * 4);
    for (let y = 0; y < atmosphereTexels; y++)
        for (let x = 0; x < atmosphereTexels; x++) {
            const from = (y % texels) * texels + (x % texels);
            channels.forEach((values, channel) => {
                data[(y * atmosphereTexels + x) * 4 + channel] = DataUtils.toHalfFloat(values[from]);
            });
        }
    return data;
};

/** How thick the wall of fog over a world point is, from 0 in the clear between to 1, the air having `drifted` so far. */
export const fogWallAt = ([x, z]: Vec2, drifted: Vec2): number => {
    const { texels, wallMeters } = fogNoiseConfig;
    const walls = tileOf()[1];
    const wrap = (metres: number) => (((metres / wallMeters) % texels) + texels) % texels;
    const [u, v] = [wrap(x - drifted[0]), wrap(z - drifted[1])];
    const [column, row] = [Math.floor(u) % texels, Math.floor(v) % texels];
    const at = (i: number, j: number) => walls[((row + j) % texels) * texels + ((column + i) % texels)];
    const [across, down] = [u - Math.floor(u), v - Math.floor(v)];
    return lerp(lerp(at(0, 0), at(1, 0), across), lerp(at(0, 1), at(1, 1), across), down);
};
