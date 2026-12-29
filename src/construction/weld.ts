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

const hashOf = (channels: readonly Channel[], corner: number): number => {
    let hash = 0x811c9dc5;
    for (const { bits, stride } of channels)
        for (let i = corner * stride; i < (corner + 1) * stride; i++) {
            hash = Math.imul(hash ^ bits[i], 0x9e3779b1);
            hash ^= hash >>> 15;
        }
    return hash >>> 0;
};

const alike = (channels: readonly Channel[], a: number, b: number): boolean => {
    for (const { bits, stride } of channels)
        for (let i = 0; i < stride; i++) if (bits[a * stride + i] !== bits[b * stride + i]) return false;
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
    const indices = new Uint32Array(count);
    const kept = new Uint32Array(count);
    let keptCount = 0;
    // An open hash table at most half full, of indices into `kept`, one up so that 0 is an empty place.
    const size = 2 ** Math.ceil(Math.log2(Math.max(2, count * 2)));
    const table = new Uint32Array(size);
    for (let corner = 0; corner < count; corner++) {
        let place = hashOf(channels, corner) & (size - 1);
        while (table[place] && !alike(channels, kept[table[place] - 1], corner)) place = (place + 1) & (size - 1);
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
    indices: readonly number[],
    positions: Float32Array,
): { indices: Uint16Array | Uint32Array; positions: Float32Array } => {
    const placeOf = new Int32Array(positions.length / 3).fill(-1);
    const kept: number[] = [];
    for (const point of indices) {
        if (placeOf[point] >= 0) continue;

        placeOf[point] = kept.push(point) - 1;
    }
    const places = indices.map((point) => placeOf[point]);
    return {
        indices: kept.length > 0xffff ? Uint32Array.from(places) : Uint16Array.from(places),
        positions: keeping(channelOf(positions, 3), Uint32Array.from(kept)),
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
