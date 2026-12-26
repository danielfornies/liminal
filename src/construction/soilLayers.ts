import { isLoose, undermostFirst } from '../design/soils';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import { clamp, smoothstep } from '../shared/math';
import { valueNoise } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { type Side, sides } from '../types/world';
import { openSpanOf } from './edgeFrame';
import { soilAt, type TerrainShape } from './terrain';

/**
 * One ground of a chunk over the points of its grid, row by row from its corner: how much of it `covers` whatever lies
 * under it, from 0 where there is none to 1 where nothing under it shows.
 */
export type SoilLayer = { soil: MaterialKey; covers: Float32Array };

/** How many points of the grid either side of the line a loose ground thins out over, and a firm one such as a path. */
const spread = { loose: 3, firm: 1 } as const;

/** How far in over a built floor the ground beside it creeps, in metres, and how much that wanders along it. */
const creep = { reach: 2.1, wander: 0.75, wavelength: 1.9 } as const;

/** The nine grounds of `ChunkInfo.soils` that lie straight beside the chunk. */
const besideIndex = { n: 1, w: 3, e: 5, s: 7 } as const satisfies Record<Side, number>;

/** `values` on a grid `row` wide, each averaged with those up to `radius` from it along one axis, the nearest the most. */
const averaged = (values: Float32Array, row: number, radius: number, stride: number): Float32Array => {
    const out = new Float32Array(values.length);
    const total = (radius + 1) ** 2;
    for (let index = 0; index < values.length; index++) {
        const along = stride === 1 ? index % row : Math.floor(index / row);
        if (along < radius || along >= row - radius) continue;

        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += values[index + k * stride] * (radius + 1 - Math.abs(k));
        out[index] = sum / total;
    }
    return out;
};

/** The layers whose `shares` of each point come to 1 together, given from the undermost up. */
const layersOf = (shares: readonly { soil: MaterialKey; shares: Float32Array }[]): SoilLayer[] => {
    const under = new Float32Array(shares[0].shares.length);
    return shares.map(({ soil, shares: own }) => ({
        soil,
        covers: own.map((share, index) => {
            under[index] += share;
            return share > 0 ? share / under[index] : 0;
        }),
    }));
};

/**
 * The grounds at the points of a grid `count` cells a side over the chunk, from the undermost up, each thinning out
 * over the last where the two run into one another. Every chunk works them out alike from the world's own points, so they
 * run on unbroken across the seam. `floor` is the chunk's own, which lies under the rest where it `isFlat`.
 */
export const soilLayers = (terrain: TerrainShape, floor: MaterialKey, count: number, isFlat = false): SoilLayer[] => {
    const step = worldConfig.chunkSize / count;
    const margin = spread.loose;
    const wide = count + 1 + margin * 2;
    const kinds = Array.from(
        { length: wide * wide },
        (_, index) =>
            soilAt(terrain, [((index % wide) - margin) * step, (Math.floor(index / wide) - margin) * step]) ?? floor,
    );
    const found = [...new Set(kinds)].sort((a, b) =>
        isFlat && (a === floor || b === floor) ? Number(b === floor) - Number(a === floor) : undermostFirst(a, b),
    );
    if (found.length === 1) return [{ soil: found[0], covers: new Float32Array((count + 1) ** 2).fill(1) }];

    const spreadOf = (soil: MaterialKey): Float32Array => {
        const there = Float32Array.from(kinds, (kind) => (kind === soil ? 1 : 0));
        const radius = isLoose(soil) ? spread.loose : spread.firm;
        const across = averaged(averaged(there, wide, radius, 1), wide, radius, wide);
        return Float32Array.from({ length: (count + 1) ** 2 }, (_, index) => {
            const [i, j] = [index % (count + 1), Math.floor(index / (count + 1))];
            return across[(j + margin) * wide + i + margin];
        });
    };
    const spreads = found.map((soil) => ({ soil, shares: spreadOf(soil) }));
    const [firm, loose] = [false, true].map((isWanted) => spreads.filter(({ soil }) => isLoose(soil) === isWanted));
    const sumOf = (some: typeof spreads, index: number) => some.reduce((sum, { shares }) => sum + shares[index], 0);
    // What a firm ground leaves is shared out among the loose ones, which it does not thin out with.
    for (let index = 0; index < (count + 1) ** 2; index++) {
        const [held, free] = [Math.min(1, sumOf(firm, index)), sumOf(loose, index)];
        if (free > 0) for (const { shares } of loose) shares[index] *= (1 - held) / free;
    }
    return layersOf(spreads).filter(({ covers }) => covers.some((cover) => cover > 0));
};

/**
 * What creeps in over a built floor in the open from the grounds beside it, on a grid as {@link soilLayers}': whole along
 * the ways it comes in by, and thinning out in tongues over a couple of metres.
 */
export const creepingSoils = ({ edges, soils = [] }: ChunkInfo, terrain: TerrainShape, count: number): SoilLayer[] => {
    const size = worldConfig.chunkSize;
    const layers = new Map<MaterialKey, Float32Array>();
    for (const side of sides) {
        const soil = soils[besideIndex[side]];
        const span = openSpanOf(edges[side].shape);
        if (!soil || !span || Math.abs(edges[side].level) > 0.05) continue;

        const covers = layers.get(soil) ?? new Float32Array((count + 1) ** 2);
        layers.set(soil, covers);
        for (let index = 0; index < covers.length; index++) {
            const point: Vec2 = [index % (count + 1), Math.floor(index / (count + 1))].map(
                (cell) => (cell * size) / count,
            ) as Vec2;
            const [across, along] = side === 'n' || side === 's' ? [point[1], point[0]] : [point[0], point[1]];
            const inward = side === 'n' || side === 'w' ? across : size - across;
            if (inward > creep.reach * 2) continue;

            const [wx, wz] = [
                (point[0] + terrain.origin[0]) / creep.wavelength,
                (point[1] + terrain.origin[1]) / creep.wavelength,
            ];
            const reach = creep.reach * (1 + creep.wander * valueNoise(wx, wz, 7403));
            const aside = Math.max(0, span[0] - along, along - span[1]);
            const cover = 1 - smoothstep(0, reach, inward + aside * 1.4);
            covers[index] = Math.max(covers[index], clamp(cover, 0, 1));
        }
    }
    return [...layers]
        .sort(([a], [b]) => undermostFirst(a, b))
        .map(([soil, covers]) => ({ soil, covers }))
        .filter(({ covers }) => covers.some((cover) => cover > 0));
};
