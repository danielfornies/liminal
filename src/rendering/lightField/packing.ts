import { worldConfig } from '../../design/worldConfig';
import {
    ambientTerms,
    type BakeSource,
    bounceConfig,
    bouncesAgain,
    lightFieldConfig,
    lowestCell,
    moodAt,
    sendingKey,
    shadeAt,
    skyShare,
} from './bake';
import { surfaceConfig } from './surfaces';

/**
 * The most a bake on the GPU holds (see `ComputeBake.ts`). The fixtures of nine chunks within their budget
 * of lights, and twice the patches and sending groups of the busiest rooms, fit with room to spare; a
 * neighbourhood that still holds more is baked on the CPU.
 */
export const packingCapacity = { fixtures: 512, patches: 16384, groups: 8192, wallWords: 1024 } as const;

/** Squares of `surfaceConfig.cell` metres along each side of the three chunks a bake reads. */
export const squaresAcross = (worldConfig.chunkSize * 3) / surfaceConfig.cell;

/**
 * What a bake on the GPU reads of a {@link BakeSource}, in flat arrays ready for its buffers:
 *
 * - `fixtures`: eight floats each, world position x, y, z and reach, then colour r, g, b and 0;
 * - `patches`: twelve floats each, in the order of their groups: position, normal, and albedo times the
 *   share of what falls on it the patch sends on, each followed by a 0;
 * - `groups`: the patches of a square that send their light as one (see `sendingKey`), four integers each:
 *   the first patch, how many, the square and 0;
 * - `squares`: the squares from the corner of the chunks read, row by row, two integers each: the first
 *   group standing in it and how many;
 * - `walls`: the occupancy grid of the source, one bit a cell, 32 to a word, row by row;
 * - `columns`: the ambient fill of each column of cells, row by row, unlit and lit (see `ambientTerms`), then what its
 *   bounced light is multiplied by (see `bouncesAgain`), and nothing;
 * - `sky`: each layer's share of the sky's fill (see `skyShare`).
 */
export type PackedBake = {
    fixtures: Float32Array;
    fixtureCount: number;
    patches: Float32Array;
    groups: Uint32Array;
    groupCount: number;
    squares: Uint32Array;
    walls: Uint32Array;
    columns: Float32Array;
    sky: Float32Array;
};

const packFixtures = (source: BakeSource): Float32Array => {
    const out = new Float32Array(source.fixtures.length * 8);
    source.fixtures.forEach(({ x, y, z, reach, r, g, b }, index) => {
        out.set([x, y, z, reach, r, g, b, 0], index * 8);
    });
    return out;
};

/**
 * The patches of `source` sorted into groups by square, then by `sendingKey`: each as one number holding
 * its square, its key and, in the low 16 bits, its index. Patches outside the chunks read are left out.
 */
const sendingOrder = (source: BakeSource): Float64Array => {
    const { stride, cell } = surfaceConfig;
    const patches = source.surfaces;
    const [left, top] = [source.origin[0] - worldConfig.chunkSize, source.origin[1] - worldConfig.chunkSize];
    const sorted = new Float64Array(patches.length / stride);
    let count = 0;
    for (let i = 0; i < patches.length; i += stride) {
        const across = Math.floor((patches[i] - left) / cell);
        const down = Math.floor((patches[i + 2] - top) / cell);
        if (across < 0 || down < 0 || across >= squaresAcross || down >= squaresAcross) continue;

        const key = sendingKey(patches[i + 1], patches[i + 3], patches[i + 4], patches[i + 5]);
        // Well inside a double's exact integers: fewer than 2¹⁰ squares, keys within ±2¹⁵, 2¹⁶ patches.
        sorted[count++] = ((down * squaresAcross + across) * 65536 + key + 32768) * 65536 + i / stride;
    }
    return sorted.subarray(0, count).sort();
};

/** The patches of `source`, their sending groups and the groups of each square (see {@link PackedBake}). */
const packPatches = (source: BakeSource) => {
    const { stride } = surfaceConfig;
    const patches = source.surfaces;
    const order = sendingOrder(source);
    const packed = new Float32Array(order.length * 12);
    const groups = new Uint32Array(order.length * 4);
    const squares = new Uint32Array(squaresAcross * squaresAcross * 2);
    let groupCount = 0;
    for (let position = 0; position < order.length; position++) {
        const sorted = order[position];
        const i = (sorted % 65536) * stride;
        const share = (bounceConfig.gain * patches[i + 6]) / Math.PI;
        const at = position * 12;
        for (let k = 0; k < 3; k++) {
            packed[at + k] = patches[i + k];
            packed[at + 4 + k] = patches[i + 3 + k];
            packed[at + 8 + k] = patches[i + 7 + k] * share;
        }
        const group = Math.floor(sorted / 65536);
        if (position > 0 && Math.floor(order[position - 1] / 65536) === group) {
            groups[groupCount * 4 - 3]++;
            continue;
        }
        const square = Math.floor(group / 65536);
        if (squares[square * 2 + 1] === 0) squares[square * 2] = groupCount;
        squares[square * 2 + 1]++;
        groups[groupCount * 4] = position;
        groups[groupCount * 4 + 1] = 1;
        groups[groupCount * 4 + 2] = square;
        groupCount++;
    }
    return { patches: packed, groups: groups.subarray(0, groupCount * 4), squares };
};

const packWalls = ({ occupancy }: BakeSource): Uint32Array => {
    const words = new Uint32Array(Math.ceil(occupancy.blocked.length / 32));
    occupancy.blocked.forEach((blocked, index) => {
        if (blocked) words[index >> 5] |= 1 << (index & 31);
    });
    return words;
};

const packColumns = (source: BakeSource): Float32Array => {
    const side = lightFieldConfig.cellsPerChunk;
    const out = new Float32Array(side * side * 4);
    for (let row = 0; row < side; row++) {
        for (let column = 0; column < side; column++) {
            const [x, z] = [source.origin[0] + column + 0.5, source.origin[1] + row + 0.5];
            const index = row * side + column;
            const terms = ambientTerms(
                source.outdoor,
                shadeAt(source.seed, x, z),
                moodAt(source.seed, x, z),
                source.darkness[index],
            );
            out.set([...terms, bouncesAgain(source.outdoor, source.darkness[index])], index * 4);
        }
    }
    return out;
};

const packSky = (source: BakeSource): Float32Array =>
    Float32Array.from({ length: lightFieldConfig.layers }, (_, layer) =>
        skyShare(source.skyRim, lowestCell(source.floor) + layer - source.floor),
    );

/** Packs `source` for a bake on the GPU, or nothing if it holds more than the GPU bake has room for. */
export const packBake = (source: BakeSource): PackedBake | undefined => {
    const capacity = packingCapacity;
    if (source.fixtures.length > capacity.fixtures) return undefined;
    if (source.surfaces.length / surfaceConfig.stride > capacity.patches) return undefined;
    if (Math.ceil(source.occupancy.blocked.length / 32) > capacity.wallWords) return undefined;

    const { patches, groups, squares } = packPatches(source);
    if (groups.length / 4 > capacity.groups) return undefined;

    return {
        fixtures: packFixtures(source),
        fixtureCount: source.fixtures.length,
        patches,
        groups,
        groupCount: groups.length / 4,
        squares,
        walls: packWalls(source),
        columns: packColumns(source),
        sky: packSky(source),
    };
};
