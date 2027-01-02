import { gunzipSync } from 'three/addons/libs/fflate.module.js';
import { type ScanId, scanIds } from '../../design/scans';
import { clamp, lerp } from '../../shared/math';
import { servedUrl } from '../../shared/served';
import type { Vec3 } from '../../types/geometry';
import type { Bounds, Solid } from './sdf';
import type { SculptedMesh } from './surfaceNets';

/**
 * Sculptures scanned in museums (`design/scans.ts`), as `scripts/scans/import.ts` leaves them in
 * `public/scans/`: stood upright at the size they stand in the world, feet at the origin and facing +z.
 * Each holds its surface, simplified twice, and its distance field, so a scan is drawn as it was carved and
 * also comes apart, blends or morphs as any sculpted solid does (`sdf.ts`).
 */

/** A scan's surface: vertices with smooth normals, and the triangles of its fine and coarse levels. */
export type ScanSurface = {
    positions: Float32Array;
    normals: Float32Array;
    fine: Uint16Array | Uint32Array;
    coarse: Uint16Array | Uint32Array;
};

/** Distances to a scan's surface sampled on a grid, `counts` points each way from `origin`, `cell` apart. */
type ScanGrid = { origin: Vec3; cell: number; counts: Vec3 };

/** A scan's distance field as it is written: `range` the farthest distance it holds, in metres. */
type StoredField = ScanGrid & { range: number; values: Uint8Array };

export type ScanData = { bounds: Bounds; surface: ScanSurface; field: StoredField };

/** What {@link encodeScan} takes: the field still as distances in metres, negative inside. */
export type ScanSource = {
    bounds: Bounds;
    surface: Omit<ScanSurface, 'normals'>;
    field: ScanGrid & { distances: Float32Array };
};

const magic = 0x314e4353; // 'SCN1'

/**
 * A distance in a byte. Its square root is spread over the byte, so steps are finest near the surface,
 * where meshing reads them, and coarse far off, where only the sign and a rough bound matter.
 */
const quantise = (distance: number, range: number): number =>
    Math.round(127.5 + 127.5 * Math.sign(distance) * Math.sqrt(Math.min(Math.abs(distance) / range, 1)));

const distanceTable = (range: number): Float32Array =>
    Float32Array.from({ length: 256 }, (_, q) => {
        const s = (q - 127.5) / 127.5;
        return Math.sign(s) * s * s * range;
    });

/**
 * How far from its surface a scan's field holds true distances, as a share of its longest side. Beyond, it
 * says only that a point is this far or more, which is all blending and meshing need; and so empty space
 * packs to almost nothing.
 */
const fieldReach = 0.06;

/** Steps a position is rounded to across the bounds: half a millimetre on a statue two metres tall. */
const positionSteps = 4095;

const aligned = (offset: number): number => (offset + 3) & ~3;

/**
 * Triangles' corners each written as how far below the next new vertex it is: 0 for a new one, small for one
 * used lately. With the vertices in the order they are first used, the numbers stay small and pack well.
 */
const toHighWater = (corners: ArrayLike<number>): number[] => {
    let next = 0;
    return Array.from(corners, (corner) => {
        const code = next - corner;
        if (code < 0) throw new Error('Vertices must come in the order the fine triangles first use them');
        if (corner === next) next++;
        return code;
    });
};

const fromHighWater = (codes: ArrayLike<number>, into: Uint16Array | Uint32Array): void => {
    let next = 0;
    for (let i = 0; i < codes.length; i++) {
        const corner = next - codes[i];
        into[i] = corner;
        if (corner === next) next++;
    }
};

const indexArray = (vertexCount: number, length: number) =>
    vertexCount > 0xffff ? new Uint32Array(length) : new Uint16Array(length);

/** Normals at each vertex, the mean of its triangles' weighted by their area. */
export const smoothNormals = (positions: Float32Array, triangles: ArrayLike<number>): Float32Array => {
    const normals = new Float32Array(positions.length);
    for (let t = 0; t < triangles.length; t += 3) {
        const [a, b, c] = [triangles[t] * 3, triangles[t + 1] * 3, triangles[t + 2] * 3];
        const [ux, uy, uz] = [
            positions[b] - positions[a],
            positions[b + 1] - positions[a + 1],
            positions[b + 2] - positions[a + 2],
        ];
        const [vx, vy, vz] = [
            positions[c] - positions[a],
            positions[c + 1] - positions[a + 1],
            positions[c + 2] - positions[a + 2],
        ];
        const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        for (const corner of [a, b, c]) for (let axis = 0; axis < 3; axis++) normals[corner + axis] += face[axis];
    }
    for (let i = 0; i < normals.length; i += 3) {
        const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
        for (let axis = 0; axis < 3; axis++) normals[i + axis] /= length;
    }
    return normals;
};

/**
 * A scan as bytes, laid out little-endian in sections each starting on four bytes: the header and bounds;
 * the positions rounded to {@link positionSteps} over the bounds, each as a step from the one before; the
 * fine triangles (see {@link toHighWater}), and the coarse; the field's grid; its
 * distances as bytes (see {@link quantise}).
 */
export const encodeScan = ({ bounds, surface, field }: ScanSource): Uint8Array => {
    const vertexCount = surface.positions.length / 3;
    const indexBytes = vertexCount > 0xffff ? 4 : 2;
    const [nx, ny, nz] = field.counts;
    const [min, max] = bounds;
    const longest = Math.max(...max.map((value, axis) => value - min[axis]));
    const farthest = field.distances.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-6);
    const range = Math.min(farthest, longest * fieldReach);
    const sizes = [
        4 + 24 + 12,
        vertexCount * 6,
        0,
        surface.fine.length * indexBytes,
        surface.coarse.length * indexBytes,
        16 + 4 + 12,
        nx * ny * nz,
    ];
    const offsets = sizes.reduce<number[]>((all, size, i) => [...all, i ? aligned(all[i - 1] + sizes[i - 1]) : 0], []);
    const buffer = new ArrayBuffer(aligned(offsets[6] + sizes[6]));
    const view = new DataView(buffer);
    view.setUint32(0, magic, true);
    bounds.flat().forEach((value, i) => view.setFloat32(4 + i * 4, value, true));
    [vertexCount, surface.fine.length, surface.coarse.length].forEach((value, i) =>
        view.setUint32(28 + i * 4, value, true),
    );
    // Each position as the step from the vertex before it, which is mostly a near neighbour.
    const quantised = Array.from(surface.positions, (value, i) => {
        const axis = i % 3;
        const t = (value - min[axis]) / Math.max(max[axis] - min[axis], 1e-9);
        return Math.round(clamp(t, 0, 1) * positionSteps);
    });
    for (let i = 0; i < vertexCount * 3; i++) {
        view.setUint16(offsets[1] + i * 2, (quantised[i] - (i >= 3 ? quantised[i - 3] : 0)) & 0xffff, true);
    }
    for (const [section, triangles] of [
        [3, surface.fine],
        [4, surface.coarse],
    ] as const)
        (section === 3 ? toHighWater(triangles) : Array.from(triangles)).forEach((code, i) =>
            indexBytes === 4
                ? view.setUint32(offsets[section] + i * 4, code, true)
                : view.setUint16(offsets[section] + i * 2, code, true),
        );
    [...field.origin, field.cell].forEach((value, i) => view.setFloat32(offsets[5] + i * 4, value, true));
    view.setFloat32(offsets[5] + 16, range, true);
    field.counts.forEach((value, i) => view.setUint32(offsets[5] + 20 + i * 4, value, true));
    const values = new Uint8Array(buffer, offsets[6], sizes[6]);
    field.distances.forEach((distance, i) => {
        values[i] = quantise(distance, range);
    });
    return new Uint8Array(buffer);
};

/** Reads what {@link encodeScan} wrote. */
export const decodeScan = (buffer: ArrayBuffer): ScanData => {
    const view = new DataView(buffer);
    if (!isScan(buffer)) throw new Error('Not a scan');

    const read = (offset: number, count: number) =>
        Array.from({ length: count }, (_, i) => view.getFloat32(offset + i * 4, true));
    const min = read(4, 3) as Vec3;
    const max = read(16, 3) as Vec3;
    const [vertexCount, fineCount, coarseCount] = [28, 32, 36].map((offset) => view.getUint32(offset, true));
    const indexBytes = vertexCount > 0xffff ? 4 : 2;
    const sizes = [40, vertexCount * 6, 0, fineCount * indexBytes, coarseCount * indexBytes, 32];
    const offsets = sizes.reduce<number[]>((all, size, i) => [...all, i ? aligned(all[i - 1] + sizes[i - 1]) : 0], []);
    const positions = new Float32Array(vertexCount * 3);
    const quantised = new Uint16Array(vertexCount * 3);
    for (let i = 0; i < vertexCount * 3; i++) {
        const axis = i % 3;
        quantised[i] = view.getUint16(offsets[1] + i * 2, true) + (i >= 3 ? quantised[i - 3] : 0);
        positions[i] = lerp(min[axis], max[axis], quantised[i] / positionSteps);
    }
    const triangles = (section: number, count: number) => {
        const codes = Array.from({ length: count }, (_, i) =>
            indexBytes === 4
                ? view.getUint32(offsets[section] + i * 4, true)
                : view.getUint16(offsets[section] + i * 2, true),
        );
        const array = indexArray(vertexCount, count);
        if (section === 3) fromHighWater(codes, array);
        else array.set(codes);
        return array;
    };
    const fine = triangles(3, fineCount);
    const [ox, oy, oz, cell, range] = read(offsets[5], 5);
    const counts = [0, 1, 2].map((i) => view.getUint32(offsets[5] + 20 + i * 4, true)) as Vec3;
    const fieldStart = aligned(offsets[5] + sizes[5]);
    return {
        bounds: [min, max],
        surface: { positions, normals: smoothNormals(positions, fine), fine, coarse: triangles(4, coarseCount) },
        field: {
            origin: [ox, oy, oz],
            cell,
            counts,
            range,
            values: new Uint8Array(buffer, fieldStart, counts[0] * counts[1] * counts[2]),
        },
    };
};

/**
 * The scans loaded so far, by id: each its file's bytes, zipped as they came, until it is first drawn, since most rooms draw few
 * of them and together they unpack to three times the size.
 */
const library = new Map<ScanId, ArrayBuffer | ScanData>();

const isScan = (buffer: ArrayBuffer): boolean =>
    buffer.byteLength > 4 && new DataView(buffer).getUint32(0, true) === magic;

/** Whether a file's bytes are gzipped. */
const isGzipped = (bytes: Uint8Array): boolean => bytes[0] === 0x1f && bytes[1] === 0x8b;

const gunzipped = (buffer: ArrayBuffer): ArrayBuffer => {
    const bytes = new Uint8Array(buffer);
    return isGzipped(bytes) ? gunzipSync(bytes).slice().buffer : buffer;
};

/** The name of a scan's file in `public/scans/`. */
export const scanFile = (id: ScanId): string => `${id}.scan`;

/**
 * Loads every scan, `read` fetching a file's bytes by its name in `public/scans/`. A chunk is built only once
 * this has settled: what it draws, though not where, depends on the scans.
 */
export const loadScans = async (read: (file: string) => Promise<ArrayBuffer>): Promise<void> => {
    await Promise.all(
        scanIds.map(async (id) => {
            if (library.has(id)) return;

            const bytes = await read(scanFile(id));
            // Unpacked only when drawn, so a page served in a file's place is caught here, not halfway through a room.
            if (!isGzipped(new Uint8Array(bytes)) && !isScan(bytes)) throw new Error(`${scanFile(id)} is not a scan`);

            library.set(id, bytes);
        }),
    );
};

/** Loads the scans as the page or a worker serves them. */
export const fetchScans = (): Promise<void> =>
    loadScans(async (file) => {
        const response = await fetch(servedUrl(`scans/${file}`));
        if (!response.ok) throw new Error(`Scan ${file} would not load: ${response.status}`);
        return response.arrayBuffer();
    });

/** Thrown where a room draws a scan before the scans are loaded. */
export class MissingScan extends Error {
    constructor(id: ScanId) {
        super(`Scan ${id} is not loaded: call loadScans before building`);
    }
}

export const scanOf = (id: ScanId): ScanData => {
    const scan = library.get(id);
    if (!scan) throw new MissingScan(id);
    if (!(scan instanceof ArrayBuffer)) return scan;

    const decoded = decodeScan(gunzipped(scan));
    library.set(id, decoded);
    return decoded;
};

/** The box a scan's surface fits in, feet at y 0. */
export const scanBounds = (id: ScanId): Bounds => scanOf(id).bounds;

/** A scan's surface at its fine or coarse level as loose triangles, as meshed solids are drawn. */
export const scanMesh = (id: ScanId, fine: boolean): SculptedMesh => {
    const { positions, normals, fine: fineTriangles, coarse } = scanOf(id).surface;
    const triangles = fine ? fineTriangles : coarse;
    const loosePositions = new Float32Array(triangles.length * 3);
    const looseNormals = new Float32Array(triangles.length * 3);
    for (let corner = 0; corner < triangles.length; corner++)
        for (let axis = 0; axis < 3; axis++) {
            loosePositions[corner * 3 + axis] = positions[triangles[corner] * 3 + axis];
            looseNormals[corner * 3 + axis] = normals[triangles[corner] * 3 + axis];
        }
    return { positions: loosePositions, normals: looseNormals };
};

/** How many triangles a scan draws at its fine level. */
export const scanTriangles = (id: ScanId): number => scanOf(id).surface.fine.length / 3;

/**
 * A scan as a solid: its stored distances read between grid points, and beyond the grid the distance to it
 * added on, which overstates a little, as a bound may.
 */
export const scanSolid = (id: ScanId): Solid => {
    const { field, bounds } = scanOf(id);
    const { origin, cell, counts, range, values } = field;
    const table = distanceTable(range);
    const [nx, ny, nz] = counts;
    const [ox, oy, oz] = origin;
    const [mx, my, mz] = [nx - 1, ny - 1, nz - 1];
    const strideZ = nx * ny;
    const inverse = 1 / cell;
    return {
        field: (x, y, z) => {
            const gx = (x - ox) * inverse;
            const gy = (y - oy) * inverse;
            const gz = (z - oz) * inverse;
            const cx = gx < 0 ? 0 : gx > mx ? mx : gx;
            const cy = gy < 0 ? 0 : gy > my ? my : gy;
            const cz = gz < 0 ? 0 : gz > mz ? mz : gz;
            const outside = cx === gx && cy === gy && cz === gz ? 0 : Math.hypot(gx - cx, gy - cy, gz - cz) * cell;
            const i = Math.min(Math.floor(cx), mx - 1);
            const j = Math.min(Math.floor(cy), my - 1);
            const k = Math.min(Math.floor(cz), mz - 1);
            const [fx, fy, fz] = [cx - i, cy - j, cz - k];
            const base = i + j * nx + k * strideZ;
            const at = (offset: number) => table[values[base + offset]];
            const near = lerp(lerp(at(0), at(1), fx), lerp(at(nx), at(nx + 1), fx), fy);
            const far = lerp(
                lerp(at(strideZ), at(strideZ + 1), fx),
                lerp(at(strideZ + nx), at(strideZ + nx + 1), fx),
                fy,
            );
            return lerp(near, far, fz) + outside;
        },
        bounds: [
            [Math.max(bounds[0][0], ox), Math.max(bounds[0][1], oy), Math.max(bounds[0][2], oz)],
            [
                Math.min(bounds[1][0], ox + mx * cell),
                Math.min(bounds[1][1], oy + my * cell),
                Math.min(bounds[1][2], oz + mz * cell),
            ],
        ],
    };
};
