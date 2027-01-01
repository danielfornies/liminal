import { clamp, lerp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import type { Bounds } from '../sculpt/sdf';
import type { SculptedMesh } from '../sculpt/surfaceNets';

/**
 * The shape of a small thing scanned with its photograph (`materials/textures/likenesses.ts`): vertices with the normals it
 * was modelled with and where each lies in the photograph, and the triangles of its fine and coarse levels.
 */
export type LikenessShape = {
    bounds: Bounds;
    positions: ArrayLike<number>;
    normals: ArrayLike<number>;
    uvs: ArrayLike<number>;
    fine: ArrayLike<number>;
    coarse: ArrayLike<number>;
};

const steps = 0xffff;
/** Whole numbers before the vertices: how many vertices, and corners of each level. The bounds follow, as floats. */
const headerBytes = 6 + 24;

/**
 * A shape as bytes: its counts and bounds; positions rounded over the bounds and places in the photograph over all of it,
 * in two bytes each; normals in one byte an axis; then the corners of both levels.
 */
export const encodeLikeness = ({ bounds, positions, normals, uvs, fine, coarse }: LikenessShape): Uint8Array => {
    const vertices = positions.length / 3;
    const bytes = new Uint8Array(headerBytes + vertices * 13 + (fine.length + coarse.length) * 2);
    const view = new DataView(bytes.buffer);
    [vertices, fine.length, coarse.length].forEach((count, i) => view.setUint16(i * 2, count, true));
    bounds.flat().forEach((value, i) => view.setFloat32(6 + i * 4, value, true));
    let at = headerBytes;
    const write = (share: number) => {
        view.setUint16(at, Math.round(clamp(share, 0, 1) * steps), true);
        at += 2;
    };
    const [min, max] = bounds;
    for (let i = 0; i < positions.length; i++)
        write((positions[i] - min[i % 3]) / Math.max(max[i % 3] - min[i % 3], 1e-9));
    for (let i = 0; i < uvs.length; i++) write(uvs[i]);
    for (let i = 0; i < normals.length; i++) view.setInt8(at++, Math.round(clamp(normals[i], -1, 1) * 127));
    for (const level of [fine, coarse])
        for (let i = 0; i < level.length; i++) {
            view.setUint16(at, level[i], true);
            at += 2;
        }
    return bytes;
};

/** Reads what {@link encodeLikeness} wrote. */
export const decodeLikeness = (bytes: Uint8Array): LikenessShape => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [vertices, fineCount, coarseCount] = [0, 2, 4].map((offset) => view.getUint16(offset, true));
    const corner = (from: number) => [0, 1, 2].map((axis) => view.getFloat32(from + axis * 4, true)) as Vec3;
    const [min, max] = [corner(6), corner(18)];
    let at = headerBytes;
    const read = (): number => {
        at += 2;
        return view.getUint16(at - 2, true);
    };
    const positions = Float32Array.from({ length: vertices * 3 }, (_, i) =>
        lerp(min[i % 3], max[i % 3], read() / steps),
    );
    const uvs = Float32Array.from({ length: vertices * 2 }, () => read() / steps);
    const normals = Float32Array.from({ length: vertices * 3 }, () => view.getInt8(at++) / 127);
    return {
        bounds: [min, max],
        positions,
        normals,
        uvs,
        fine: Uint16Array.from({ length: fineCount }, read),
        coarse: Uint16Array.from({ length: coarseCount }, read),
    };
};

/** A shape at its fine or coarse level as loose triangles, as meshed solids are drawn. */
export const looseLikeness = (shape: LikenessShape, fine: boolean): Required<SculptedMesh> => {
    const corners = fine ? shape.fine : shape.coarse;
    const spread = (values: ArrayLike<number>, stride: number) =>
        Float32Array.from(
            { length: corners.length * stride },
            (_, i) => values[corners[Math.floor(i / stride)] * stride + (i % stride)],
        );
    return { positions: spread(shape.positions, 3), normals: spread(shape.normals, 3), uvs: spread(shape.uvs, 2) };
};
