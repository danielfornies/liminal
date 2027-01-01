import { driveStride } from '../shared/drives';
import type { BatchedGeometry } from './MeshBatcher';

/**
 * A slot's triangles, three `indices` into its `corners` each, with every corner told once: what {@link welded}
 * makes of loose triangles.
 */
export type WeldedGeometry = Pick<BatchedGeometry, 'slot'> & {
    indices: Uint32Array;
    corners: Omit<BatchedGeometry, 'slot'>;
};

/** An array of `stride` numbers a corner, and the same numbers as bits, to hash and compare. */
type Channel = { values: Float32Array; bits: Uint32Array; stride: number };

const channelOf = (values: Float32Array, stride: number): Channel => ({
    values,
    bits: new Uint32Array(values.buffer, values.byteOffset, values.length),
    stride,
});

/** The bits of every channel, corner by corner, so a corner is hashed and compared in one run. */
const rowsOf = (channels: readonly Channel[], count: number): { rows: Uint32Array; width: number } => {
    const width = channels.reduce((sum, { stride }) => sum + stride, 0);
    const rows = new Uint32Array(count * width);
    let column = 0;
    for (const { bits, stride } of channels) {
        for (let corner = 0; corner < count; corner++)
            for (let i = 0; i < stride; i++) rows[corner * width + column + i] = bits[corner * stride + i];
        column += stride;
    }
    return { rows, width };
};

const hashOf = (rows: Uint32Array, width: number, corner: number): number => {
    let hash = 0x811c9dc5;
    for (let i = corner * width; i < (corner + 1) * width; i++) {
        hash = Math.imul(hash ^ rows[i], 0x9e3779b1);
        hash ^= hash >>> 15;
    }
    return hash;
};

const alike = (rows: Uint32Array, width: number, a: number, b: number): boolean => {
    for (let i = 0; i < width; i++) if (rows[a * width + i] !== rows[b * width + i]) return false;
    return true;
};

/** The numbers of the corners in `kept` alone, in that order. */
const keeping = ({ values, stride }: Channel, kept: Uint32Array): Float32Array => {
    const out = new Float32Array(kept.length * stride);
    for (let corner = 0; corner < kept.length; corner++)
        for (let i = 0; i < stride; i++) out[corner * stride + i] = values[kept[corner] * stride + i];
    return out;
};

/** Finds the corners alike in every number: the first of each kind, `kept`, and which of those each corner is. */
const sameCorners = (channels: readonly Channel[], count: number): { indices: Uint32Array; kept: Uint32Array } => {
    const { rows, width } = rowsOf(channels, count);
    const indices = new Uint32Array(count);
    const kept = new Uint32Array(count);
    let keptCount = 0;
    // An open hash table at most half full, of indices into `kept`, one up so that 0 is an empty place.
    const size = 2 ** Math.ceil(Math.log2(Math.max(2, count * 2)));
    const table = new Uint32Array(size);
    for (let corner = 0; corner < count; corner++) {
        let place = hashOf(rows, width, corner) & (size - 1);
        while (table[place] && !alike(rows, width, kept[table[place] - 1], corner)) place = (place + 1) & (size - 1);
        if (!table[place]) {
            kept[keptCount++] = corner;
            table[place] = keptCount;
        }
        indices[corner] = table[place] - 1;
    }
    return { indices, kept: kept.subarray(0, keptCount) };
};

/** Points in space told once each, given three numbers a point, and which of them each point given is. */
export const weldedPoints = (positions: Float32Array): { indices: Uint32Array; positions: Float32Array } => {
    const channel = channelOf(positions, 3);
    const { indices, kept } = sameCorners([channel], positions.length / 3);
    return { indices, positions: keeping(channel, kept) };
};

/** Triangles, three `indices` each into `positions`, with only the points they still use. */
export const keptPoints = (
    indices: Uint32Array,
    positions: Float32Array,
): { indices: Uint16Array | Uint32Array; positions: Float32Array } => {
    const placeOf = new Int32Array(positions.length / 3).fill(-1);
    const places = new Uint32Array(indices.length);
    const kept = new Uint32Array(placeOf.length);
    let count = 0;
    for (let index = 0; index < indices.length; index++) {
        const point = indices[index];
        if (placeOf[point] < 0) {
            kept[count] = point;
            placeOf[point] = count++;
        }
        places[index] = placeOf[point];
    }
    return {
        indices: count > 0xffff ? places : new Uint16Array(places),
        positions: keeping(channelOf(positions, 3), kept.subarray(0, count)),
    };
};

/**
 * The same triangles with corners alike in every number told once, so the GPU places each once rather than once
 * for every triangle that meets there: about a third as many in most rooms. The triangles and their order stay.
 */
export const welded = ({ slot, positions, normals, uvs, hangs, drives, covers }: BatchedGeometry): WeldedGeometry => {
    const count = positions.length / 3;
    const [position, normal, uv] = [channelOf(positions, 3), channelOf(normals, 3), channelOf(uvs, 2)];
    const hang = hangs && channelOf(hangs, 4);
    const drive = drives && channelOf(drives, driveStride);
    const cover = covers && channelOf(covers, 1);
    const channels = [position, normal, uv, ...[hang, drive, cover].filter((channel) => channel !== undefined)];
    const { indices, kept: first } = sameCorners(channels, count);
    return {
        slot,
        indices,
        corners: {
            positions: keeping(position, first),
            normals: keeping(normal, first),
            uvs: keeping(uv, first),
            ...(hang ? { hangs: keeping(hang, first) } : {}),
            ...(drive ? { drives: keeping(drive, first) } : {}),
            ...(cover ? { covers: keeping(cover, first) } : {}),
        },
    };
};
