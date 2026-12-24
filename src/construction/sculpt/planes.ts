import { hashUnit } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { Field } from './sdf';
import type { SculptedMesh } from './surfaceNets';

/** The middle of the block of stone that `point` belongs to, of blocks about `size` across, strewn unevenly, by name. */
const blockOf = ([x, y, z]: Vec3, size: number): string => {
    const [column, row, layer] = [x, y, z].map((value) => Math.floor(value / size));
    let nearest = Number.POSITIVE_INFINITY;
    let name = '';
    for (let i = column - 1; i <= column + 1; i++)
        for (let j = row - 1; j <= row + 1; j++)
            for (let k = layer - 1; k <= layer + 1; k++) {
                const apart =
                    ((i + hashUnit(i, j, k, 1)) * size - x) ** 2 +
                    ((j + hashUnit(i, j, k, 2)) * size - y) ** 2 +
                    ((k + hashUnit(i, j, k, 3)) * size - z) ** 2;
                if (apart < nearest) [nearest, name] = [apart, `${size}:${i},${j},${k}`];
            }
    return name;
};

/**
 * `mesh` cut again in hard planes, as if struck out of the block with a broad chisel: every edge sharp and every side
 * flat, the planes about `size` metres across, which may differ from place to place in a few steps.
 */
export const inPlanes = ({ positions }: SculptedMesh, size: Field): SculptedMesh => {
    const names: string[] = [];
    const blocks = new Map<string, { sum: Vec3; count: number }>();
    for (let index = 0; index < positions.length; index += 3) {
        const [x, y, z] = [positions[index], positions[index + 1], positions[index + 2]];
        const name = blockOf([x, y, z], size(x, y, z));
        const block = blocks.get(name) ?? { sum: [0, 0, 0], count: 0 };
        block.sum = [block.sum[0] + x, block.sum[1] + y, block.sum[2] + z];
        block.count++;
        blocks.set(name, block);
        names.push(name);
    }
    const corners: number[] = [];
    const normals: number[] = [];
    for (let index = 0; index < names.length; index += 3) {
        const own = names.slice(index, index + 3);
        if (new Set(own).size < 3) continue;

        const [a, b, c] = own.map((name): Vec3 => {
            const { sum, count } = blocks.get(name) ?? { sum: [0, 0, 0], count: 1 };
            return [sum[0] / count, sum[1] / count, sum[2] / count];
        });
        const [u, v] = [b, c].map((corner): Vec3 => [corner[0] - a[0], corner[1] - a[1], corner[2] - a[2]]);
        const across: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const area = Math.hypot(...across);
        if (area < 1e-12) continue;

        corners.push(...a, ...b, ...c);
        for (let corner = 0; corner < 3; corner++) normals.push(...across.map((value) => value / area));
    }
    return { positions: new Float32Array(corners), normals: new Float32Array(normals) };
};
