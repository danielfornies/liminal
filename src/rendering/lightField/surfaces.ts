import type { BatchedGeometry } from '../../construction/MeshBatcher';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';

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

/** Patches summed up as faces land in them, by cell and facing: area and area-weighted position, normal and albedo. */
type Sums = Map<number, Float64Array>;

/** Adds `area` square metres of a face looking `normal`, of colour `color`, at chunk-local `(x, y, z)`. */
const addSample = (sums: Sums, [x, y, z]: Vec3, area: number, normal: Vec3, color: Vec3): void => {
    const { cell, stride } = surfaceConfig;
    const key =
        ((Math.floor(y / cell) + 512) * 64 + Math.floor(z / cell) + 16) * 64 * 6 +
        (Math.floor(x / cell) + 16) * 6 +
        facingOf(normal[0], normal[1], normal[2]);
    const sum = sums.get(key) ?? new Float64Array(stride);
    sums.set(key, sum);
    const sample = [x, y, z, ...normal, 1, ...color];
    for (let k = 0; k < stride; k++) sum[k] += sample[k] * area;
};

/**
 * Adds triangle `i` of a batch, cut into sub-triangles no longer than `sampleMeters` on a side so a big
 * floor lands in every cell it covers, each added at its centroid.
 */
const addTriangle = (sums: Sums, positions: Float32Array, normals: Float32Array, i: number, color: Vec3): void => {
    const [ax, ay, az] = [positions[i], positions[i + 1], positions[i + 2]];
    const u: Vec3 = [positions[i + 3] - ax, positions[i + 4] - ay, positions[i + 5] - az];
    const v: Vec3 = [positions[i + 6] - ax, positions[i + 7] - ay, positions[i + 8] - az];
    const area = 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    // The vertex normals say which way the face looks, whatever its winding.
    const summed = [0, 1, 2].map((axis) => normals[i + axis] + normals[i + 3 + axis] + normals[i + 6 + axis]);
    const length = Math.hypot(summed[0], summed[1], summed[2]);
    if (area < 1e-5 || length < 1e-5) return;

    const normal: Vec3 = [summed[0] / length, summed[1] / length, summed[2] / length];
    const longest = Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]));
    const cuts = Math.max(1, Math.ceil(longest / surfaceConfig.sampleMeters));
    const share = area / (cuts * cuts);
    // The centroids of the cuts² sub-triangles of a regular split, upright ones and inverted ones.
    for (let s = 0; s < cuts; s++) {
        for (let t = 0; s + t < cuts; t++) {
            for (const offset of s + t < cuts - 1 ? [1 / 3, 2 / 3] : [1 / 3]) {
                const [p, q] = [(s + offset) / cuts, (t + offset) / cuts];
                const at: Vec3 = [ax + u[0] * p + v[0] * q, ay + u[1] * p + v[1] * q, az + u[2] * p + v[2] * q];
                addSample(sums, at, share, normal, color);
            }
        }
    }
};

/**
 * Sorts every face of a chunk that light can bounce off into patches. `albedo` gives a material's mean
 * linear colour, or nothing for what sends no light on: lamps, glass, water and haze. `origin` and `floor`
 * put the chunk-local batches into the world.
 */
export const surfacePatches = (
    batches: readonly BatchedGeometry[],
    albedo: (key: MaterialKey) => { r: number; g: number; b: number } | undefined,
    origin: Vec2,
    floor: number,
): Float32Array => {
    const { maximumAlbedo, stride } = surfaceConfig;
    const sums: Sums = new Map();
    for (const { slot, positions, normals } of batches) {
        const color = albedo(slot.material);
        if (!color) continue;

        const rgb: Vec3 = [
            Math.min(color.r, maximumAlbedo),
            Math.min(color.g, maximumAlbedo),
            Math.min(color.b, maximumAlbedo),
        ];
        for (let i = 0; i < positions.length; i += 9) addTriangle(sums, positions, normals, i, rgb);
    }

    const out = new Float32Array(sums.size * stride);
    let index = 0;
    for (const sum of sums.values()) {
        const area = sum[6];
        const length = Math.hypot(sum[3], sum[4], sum[5]) || 1;
        const position = [origin[0] + sum[0] / area, floor + sum[1] / area, origin[1] + sum[2] / area];
        const normal = [sum[3] / length, sum[4] / length, sum[5] / length];
        out.set([...position, ...normal, area, sum[7] / area, sum[8] / area, sum[9] / area], index);
        index += stride;
    }
    return out;
};
