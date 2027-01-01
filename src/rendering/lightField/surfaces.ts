import type { BatchedGeometry } from '../../construction/MeshBatcher';
import type { MaterialKey } from '../../materials/materialCatalog';
import { length3 } from '../../shared/vectors';
import type { Vec2 } from '../../types/geometry';

/**
 * What a chunk's surfaces are like to the light bouncing off them: patches `cell` metres on a side, one for
 * each way a face can look (up, down and the four sides), each knowing its area and the mean colour of
 * what it is made of. A patch is `stride` floats in world metres: centre x, y, z; mean normal x, y, z;
 * area in square metres; albedo r, g, b, linear.
 */
export const surfaceConfig = {
    cell: 2,
    stride: 10,
    /** Sub-triangles are cut no longer than this on a side, so a big floor lands in every cell it covers. */
    sampleMeters: 1,
    /** Brightest albedo a patch may have: nothing real sends on all the light it takes in. */
    maximumAlbedo: 0.85,
} as const;

/** The six ways a face can look, from its normal: 0 up, 1 down, then +x, −x, +z, −z. */
export const facingOf = (nx: number, ny: number, nz: number): number => {
    if (ny > 0.7) return 0;
    if (ny < -0.7) return 1;
    if (Math.abs(nx) >= Math.abs(nz)) return nx >= 0 ? 2 : 3;
    return nz >= 0 ? 4 : 5;
};

/**
 * A chunk's faces summed into patches before anything is known of their colours, so a worker can do it as
 * it draws the chunk: one record for each patch and each material in it. A record is
 * {@link sumStride} floats: the patch's key, the material's index in `materials`, the area in square
 * metres, then the area-weighted chunk-local position x, y, z and normal x, y, z.
 */
export type SurfaceSums = { materials: MaterialKey[]; records: Float64Array };

const sumStride = 9;

/** The area of one material within a patch, which way it faces (see {@link facingOf}) and how high it lies over the chunk's floor. */
export type SummedFace = { patch: number; facing: number; material: MaterialKey; area: number; height: number };

/** The records of `sums`, one after another. */
export function* summedFaces({ materials, records }: SurfaceSums): Generator<SummedFace> {
    for (let index = 0; index < records.length; index += sumStride) {
        const [patch, material, area, , heights] = records.subarray(index, index + sumStride);
        yield { patch, facing: patch % 6, material: materials[material], area, height: heights / area };
    }
}

/** The column of cells a patch stands in, the same for all over and under it. */
export const columnOf = ({ patch }: Pick<SummedFace, 'patch'>): number => Math.floor(patch / 6) % (64 * 64);

/** Records summed up as faces land in them, by patch key and material index. */
type Sums = Map<number, Map<number, Float64Array>>;

/** What faces of material `material` that look `facing` come to in the patch that chunk-local `(x, y, z)` lies in. */
const sumAt = (sums: Sums, material: number, x: number, y: number, z: number, facing: number): Float64Array => {
    const { cell } = surfaceConfig;
    const key =
        ((Math.floor(y / cell) + 512) * 64 + Math.floor(z / cell) + 16) * 64 * 6 +
        (Math.floor(x / cell) + 16) * 6 +
        facing;
    let patch = sums.get(key);
    if (!patch) {
        patch = new Map();
        sums.set(key, patch);
    }
    let sum = patch.get(material);
    if (!sum) {
        sum = new Float64Array(sumStride);
        sum[0] = key;
        sum[1] = material;
        patch.set(material, sum);
    }
    return sum;
};

/**
 * Adds triangle `i` of a batch, cut into sub-triangles no longer than `sampleMeters` on a side so a big
 * floor lands in every cell it covers, each added at its centroid. Every triangle of a room comes through here, so it
 * builds no arrays.
 */
const addTriangle = (sums: Sums, material: number, positions: Float32Array, normals: Float32Array, i: number): void => {
    const ax = positions[i];
    const ay = positions[i + 1];
    const az = positions[i + 2];
    const ux = positions[i + 3] - ax;
    const uy = positions[i + 4] - ay;
    const uz = positions[i + 5] - az;
    const vx = positions[i + 6] - ax;
    const vy = positions[i + 7] - ay;
    const vz = positions[i + 8] - az;
    const area = 0.5 * length3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    // The vertex normals say which way the face looks, whatever its winding.
    const summedX = normals[i] + normals[i + 3] + normals[i + 6];
    const summedY = normals[i + 1] + normals[i + 4] + normals[i + 7];
    const summedZ = normals[i + 2] + normals[i + 5] + normals[i + 8];
    const length = length3(summedX, summedY, summedZ);
    if (area < 1e-5 || length < 1e-5) return;

    const nx = summedX / length;
    const ny = summedY / length;
    const nz = summedZ / length;
    const facing = facingOf(nx, ny, nz);
    const longest = Math.max(length3(ux, uy, uz), length3(vx, vy, vz), length3(ux - vx, uy - vy, uz - vz));
    const cuts = Math.max(1, Math.ceil(longest / surfaceConfig.sampleMeters));
    const share = area / (cuts * cuts);
    // The centroids of the cuts² sub-triangles of a regular split, upright ones and inverted ones.
    for (let s = 0; s < cuts; s++) {
        for (let t = 0; s + t < cuts; t++) {
            for (let k = 0; k < (s + t < cuts - 1 ? 2 : 1); k++) {
                const offset = k === 0 ? 1 / 3 : 2 / 3;
                const p = (s + offset) / cuts;
                const q = (t + offset) / cuts;
                const x = ax + ux * p + vx * q;
                const y = ay + uy * p + vy * q;
                const z = az + uz * p + vz * q;
                const sum = sumAt(sums, material, x, y, z, facing);
                sum[2] += share;
                sum[3] += x * share;
                sum[4] += y * share;
                sum[5] += z * share;
                sum[6] += nx * share;
                sum[7] += ny * share;
                sum[8] += nz * share;
            }
        }
    }
};

/** Sums every face of a chunk into patches, by material (see {@link SurfaceSums}). What is laid over a ground is no face of its own. */
export const surfaceSums = (batches: readonly BatchedGeometry[]): SurfaceSums => {
    const materials: MaterialKey[] = [];
    const sums: Sums = new Map();
    for (const { slot, positions, normals } of batches) {
        if (slot.laid) continue;

        let material = materials.indexOf(slot.material);
        if (material < 0) material = materials.push(slot.material) - 1;
        for (let i = 0; i < positions.length; i += 9) addTriangle(sums, material, positions, normals, i);
    }
    const records = new Float64Array([...sums.values()].reduce((count, patch) => count + patch.size, 0) * sumStride);
    let index = 0;
    for (const patch of sums.values()) {
        for (const sum of patch.values()) {
            records.set(sum, index);
            index += sumStride;
        }
    }
    return { materials, records };
};

/**
 * The patches of a chunk's summed faces that light can bounce off. `albedo` gives a material's mean linear
 * colour, or nothing for what sends no light on: lamps, glass, water and haze. `origin` and `floor` put the
 * chunk-local sums into the world.
 */
export const patchesOf = (
    { materials, records }: SurfaceSums,
    albedo: (key: MaterialKey) => { r: number; g: number; b: number } | undefined,
    origin: Vec2,
    floor: number,
): Float32Array => {
    const { maximumAlbedo, stride } = surfaceConfig;
    const colors = materials.map((key) => {
        const color = albedo(key);
        return (
            color && [
                Math.min(color.r, maximumAlbedo),
                Math.min(color.g, maximumAlbedo),
                Math.min(color.b, maximumAlbedo),
            ]
        );
    });
    /** By patch key: area, area-weighted position x, y, z, normal x, y, z and albedo r, g, b. */
    const patches = new Map<number, Float64Array>();
    for (let index = 0; index < records.length; index += sumStride) {
        const color = colors[records[index + 1]];
        if (!color) continue;

        const key = records[index];
        let patch = patches.get(key);
        if (!patch) {
            patch = new Float64Array(10);
            patches.set(key, patch);
        }
        const area = records[index + 2];
        patch[0] += area;
        for (let k = 1; k < 7; k++) patch[k] += records[index + 2 + k];
        for (let k = 0; k < 3; k++) patch[7 + k] += color[k] * area;
    }

    const out = new Float32Array(patches.size * stride);
    let index = 0;
    for (const sum of patches.values()) {
        const area = sum[0];
        const length = Math.hypot(sum[4], sum[5], sum[6]) || 1;
        const position = [origin[0] + sum[1] / area, floor + sum[2] / area, origin[1] + sum[3] / area];
        const normal = [sum[4] / length, sum[5] / length, sum[6] / length];
        out.set([...position, ...normal, area, sum[7] / area, sum[8] / area, sum[9] / area], index);
        index += stride;
    }
    return out;
};

/** Sorts every face of a chunk that light can bounce off into patches: {@link surfaceSums}, then {@link patchesOf}. */
export const surfacePatches = (
    batches: readonly BatchedGeometry[],
    albedo: (key: MaterialKey) => { r: number; g: number; b: number } | undefined,
    origin: Vec2,
    floor: number,
): Float32Array => patchesOf(surfaceSums(batches), albedo, origin, floor);
