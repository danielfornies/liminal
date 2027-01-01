import { cellUnit } from '../../shared/random';
import { cross, minus } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import { weldedPoints } from '../weld';
import type { Field } from './sdf';
import type { SculptedMesh } from './surfaceNets';

/** The middle of the block of stone that a point belongs to, of blocks about `size` across, strewn unevenly, by name. */
const blockOf = (x: number, y: number, z: number, size: number): string => {
    const column = Math.floor(x / size);
    const row = Math.floor(y / size);
    const layer = Math.floor(z / size);
    let nearest = Number.POSITIVE_INFINITY;
    let [ni, nj, nk] = [column, row, layer];
    for (let i = column - 1; i <= column + 1; i++)
        for (let j = row - 1; j <= row + 1; j++)
            for (let k = layer - 1; k <= layer + 1; k++) {
                const apart =
                    ((i + cellUnit(i, j, k, 1)) * size - x) ** 2 +
                    ((j + cellUnit(i, j, k, 2)) * size - y) ** 2 +
                    ((k + cellUnit(i, j, k, 3)) * size - z) ** 2;
                if (apart >= nearest) continue;

                nearest = apart;
                ni = i;
                nj = j;
                nk = k;
            }
    return `${size}:${ni},${nj},${nk}`;
};

/**
 * `mesh` cut again in hard planes, as if struck out of the block with a broad chisel: every edge sharp and every side
 * flat, the planes about `size` metres across, which may differ from place to place in a few steps.
 */
export const inPlanes = ({ positions }: SculptedMesh, size: Field): SculptedMesh => {
    // Six triangles meet at a point, more or less, and all of them have it in one block.
    const { indices: pointOf, positions: points } = weldedPoints(positions);
    const names = new Map<string, number>();
    const blocks: { sum: Vec3; count: number }[] = [];
    const blockOfPoint = Array.from({ length: points.length / 3 }, (_, point) => {
        const [x, y, z] = [points[point * 3], points[point * 3 + 1], points[point * 3 + 2]];
        const name = blockOf(x, y, z, size(x, y, z));
        const block = names.get(name) ?? blocks.push({ sum: [0, 0, 0], count: 0 }) - 1;
        names.set(name, block);
        return block;
    });
    for (let corner = 0; corner < pointOf.length; corner++) {
        const block = blocks[blockOfPoint[pointOf[corner]]];
        for (let axis = 0; axis < 3; axis++) block.sum[axis] += positions[corner * 3 + axis];
        block.count++;
    }
    const middles = blocks.map(({ sum, count }): Vec3 => [sum[0] / count, sum[1] / count, sum[2] / count]);
    const corners: number[] = [];
    const normals: number[] = [];
    for (let index = 0; index < pointOf.length; index += 3) {
        const first = blockOfPoint[pointOf[index]];
        const second = blockOfPoint[pointOf[index + 1]];
        const third = blockOfPoint[pointOf[index + 2]];
        if (first === second || second === third || third === first) continue;

        const [a, b, c] = [middles[first], middles[second], middles[third]];
        const across = cross(minus(b, a), minus(c, a));
        const area = Math.hypot(...across);
        if (area < 1e-12) continue;

        corners.push(...a, ...b, ...c);
        for (let corner = 0; corner < 3; corner++) normals.push(...across.map((value) => value / area));
    }
    return { positions: new Float32Array(corners), normals: new Float32Array(normals) };
};
