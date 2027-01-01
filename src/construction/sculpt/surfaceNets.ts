import { lerp } from '../../shared/math';
import { type Field, padded, type Solid } from './sdf';

/**
 * Triangles with smooth normals: three vertices each, not shared. `uvs` says where each lies in a picture wrapped round the
 * whole; without them it is laid flat from the side each faces.
 */
export type SculptedMesh = { positions: Float32Array; normals: Float32Array; uvs?: Float32Array };

/** The eight corners of a grid cube, as offsets from its lowest corner. */
const corners = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
];

/** The twelve edges of a grid cube, as pairs of its corners. */
const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
];

/** A grid of field samples: `n` points each way from `origin`, `cell` apart. */
type Grid = { values: Float32Array; origin: readonly number[]; n: readonly number[]; cell: number };

/** The lattice a field is meshed on: `counts` points each way from `origin`, `cell` apart. */
export type Lattice = {
    origin: readonly [number, number, number];
    counts: readonly [number, number, number];
    cell: number;
    /**
     * Whether to keep the faces across the grid edge from `start` one cell along `axis` (0 x, 1 y, 2 z):
     * meshes that meet on a shared lattice each keep their own half of the faces along the seam.
     */
    keeps?: (start: readonly [number, number, number], axis: number) => boolean;
};

/**
 * Meshes a solid by surface nets: samples its field on a grid of `cell`-sized cubes, puts one vertex in
 * each cube the surface crosses, and joins those vertices across every grid edge the surface cuts. Normals
 * come from the field's gradient, so even a coarse mesh shades as smoothly as the solid it stands for.
 */
export const meshSolid = (solid: Solid, cell: number): SculptedMesh => {
    const [min, max] = padded(solid, cell * 2);
    const counts = [0, 1, 2].map((axis) => Math.max(2, Math.ceil((max[axis] - min[axis]) / cell) + 1));
    return meshField(solid.field, { origin: min, counts: [counts[0], counts[1], counts[2]], cell });
};

/** Meshes the surface of `field` on `lattice`, as {@link meshSolid} does on a lattice round a solid. */
export const meshField = (field: Field, { origin, counts, cell, keeps }: Lattice): SculptedMesh => {
    const grid: Grid = { values: sampleGrid(field, origin, counts, cell), origin, n: counts, cell };
    const { vertices, vertexOf } = placeVertices(grid);
    const normals = gradientNormals(field, vertices, cell * 0.5);
    const positions: number[] = [];
    const vertexNormals: number[] = [];
    for (const triangle of joinedQuads(grid, vertexOf, keeps).flatMap(splitQuad(vertices)))
        appendTriangle(triangle, vertices, normals, positions, vertexNormals);
    return { positions: new Float32Array(positions), normals: new Float32Array(vertexNormals) };
};

/** One vertex per cube the surface passes through, at the mean of where it crosses the cube's edges. */
const placeVertices = ({ values, origin, n, cell }: Grid) => {
    const [nx, ny, nz] = n;
    const vertexOf = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const vertices: number[] = [];
    const cornerValues = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++)
        for (let j = 0; j < ny - 1; j++)
            for (let i = 0; i < nx - 1; i++) {
                let inside = 0;
                for (let c = 0; c < 8; c++) {
                    const [di, dj, dk] = corners[c];
                    cornerValues[c] = values[i + di + nx * (j + dj + ny * (k + dk))];
                    if (cornerValues[c] < 0) inside++;
                }
                if (inside === 0 || inside === 8) continue;
                const [sx, sy, sz] = meanCrossing(cornerValues);
                vertexOf[i + (nx - 1) * (j + (ny - 1) * k)] = vertices.length / 3;
                vertices.push(origin[0] + (i + sx) * cell, origin[1] + (j + sy) * cell, origin[2] + (k + sz) * cell);
            }
    return { vertices, vertexOf };
};

/** Where, on average, the surface crosses the edges of a cube with these corner values, in cube units. */
const meanCrossing = (cornerValues: Float32Array): number[] => {
    let [sx, sy, sz, count] = [0, 0, 0, 0];
    for (const [a, b] of edges) {
        const [va, vb] = [cornerValues[a], cornerValues[b]];
        if (va < 0 === vb < 0) continue;
        const t = va / (va - vb);
        const [ca, cb] = [corners[a], corners[b]];
        sx += lerp(ca[0], cb[0], t);
        sy += lerp(ca[1], cb[1], t);
        sz += lerp(ca[2], cb[2], t);
        count++;
    }
    return [sx / count, sy / count, sz / count];
};

/** The field's unit gradient at every vertex, by central differences `step` apart. */
const gradientNormals = (field: Field, vertices: number[], step: number): Float32Array => {
    const normals = new Float32Array(vertices.length);
    for (let v = 0; v < vertices.length; v += 3) {
        const [x, y, z] = [vertices[v], vertices[v + 1], vertices[v + 2]];
        const gx = field(x + step, y, z) - field(x - step, y, z);
        const gy = field(x, y + step, z) - field(x, y - step, z);
        const gz = field(x, y, z + step) - field(x, y, z - step);
        const length = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        normals[v] = gx / length;
        normals[v + 1] = gy / length;
        normals[v + 2] = gz / length;
    }
    return normals;
};

/**
 * The grid edges the surface cuts, each joining the vertices of the four cubes around it in a quad. For an
 * edge along `along`, `around` gives those cubes' offsets from the edge's start, in winding order.
 */
const crossedEdges = [
    {
        along: [1, 0, 0],
        around: [
            [0, -1, -1],
            [0, 0, -1],
            [0, 0, 0],
            [0, -1, 0],
        ],
    },
    {
        along: [0, 1, 0],
        around: [
            [-1, 0, -1],
            [-1, 0, 0],
            [0, 0, 0],
            [0, 0, -1],
        ],
    },
    {
        along: [0, 0, 1],
        around: [
            [-1, -1, 0],
            [0, -1, 0],
            [0, 0, 0],
            [-1, 0, 0],
        ],
    },
];

const joinedQuads = (grid: Grid, vertexOf: Int32Array, keeps: Lattice['keeps']): number[][] =>
    crossedEdges.flatMap((edge, axis) => quadsAlong(grid, vertexOf, edge.along, edge.around, axis, keeps));

const quadsAlong = (
    { values, n, origin, cell }: Grid,
    vertexOf: Int32Array,
    [ai, aj, ak]: number[],
    around: number[][],
    axis: number,
    keeps: Lattice['keeps'],
): number[][] => {
    const [nx, ny, nz] = n;
    const quads: number[][] = [];
    for (let k = 1 - ak; k < nz - 1; k++)
        for (let j = 1 - aj; j < ny - 1; j++)
            for (let i = 1 - ai; i < nx - 1; i++) {
                const here = values[i + nx * (j + ny * k)] < 0;
                if (here === values[i + ai + nx * (j + aj + ny * (k + ak))] < 0) continue;

                if (keeps && !keeps([origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell], axis)) continue;

                const quad = around.map(([di, dj, dk]) => vertexOf[i + di + (nx - 1) * (j + dj + (ny - 1) * (k + dk))]);
                if (quad.every((vertex) => vertex >= 0)) quads.push(quad);
            }
    return quads;
};

/** Splits a quad along its shorter diagonal, which follows the curve of the surface more closely. */
const splitQuad =
    (vertices: number[]) =>
    ([a, b, c, d]: number[]): number[][] => {
        const distance = (p: number, q: number) => {
            const [dx, dy, dz] = [0, 1, 2].map((axis) => vertices[p * 3 + axis] - vertices[q * 3 + axis]);
            return dx * dx + dy * dy + dz * dz;
        };
        return distance(a, c) <= distance(b, d)
            ? [
                  [a, b, c],
                  [a, c, d],
              ]
            : [
                  [a, b, d],
                  [b, c, d],
              ];
    };

/** How many grid points a block spans each way when deciding whether the surface can pass through it. */
const blockSize = 4;

/**
 * The field at every point of an `n`-point grid from `origin`, `cell` apart. Blocks of points lying well
 * clear of the surface take the value at their middle, which has the right sign, without sampling each
 * point: only points near the surface need their true distance, and most of a figure's box is empty air.
 */
const sampleGrid = (field: Field, origin: readonly number[], n: readonly number[], cell: number): Float32Array => {
    const grid: Grid = { values: new Float32Array(n[0] * n[1] * n[2]), origin, n, cell };
    for (let k0 = 0; k0 < n[2]; k0 += blockSize)
        for (let j0 = 0; j0 < n[1]; j0 += blockSize)
            for (let i0 = 0; i0 < n[0]; i0 += blockSize) sampleBlock(field, grid, [i0, j0, k0]);
    return grid.values;
};

/** Fills the block of `grid` whose lowest point is `start`, sampling each point only near the surface. */
const sampleBlock = (field: Field, { values, origin, n, cell }: Grid, start: readonly number[]) => {
    const [nx, ny] = n;
    const [ox, oy, oz] = origin;
    const [i0, j0, k0] = start;
    const [i1, j1, k1] = start.map((first, axis) => Math.min(first + blockSize, n[axis]));
    const half = [i1 - 1 - i0, j1 - 1 - j0, k1 - 1 - k0].map((count) => (count * cell) / 2);
    const middle = field(ox + i0 * cell + half[0], oy + j0 * cell + half[1], oz + k0 * cell + half[2]);
    // Generous, since blended and warped fields only roughly bound the true distance.
    const clear = Math.abs(middle) > Math.hypot(half[0], half[1], half[2]) * 1.6 + cell * 2;
    for (let k = k0; k < k1; k++)
        for (let j = j0; j < j1; j++)
            for (let i = i0; i < i1; i++)
                values[i + nx * (j + ny * k)] = clear ? middle : field(ox + i * cell, oy + j * cell, oz + k * cell);
};

/** Appends a triangle of mesh vertices, wound to face the way the field's gradient points out of the solid. */
const appendTriangle = (
    triangle: number[],
    vertices: number[],
    normals: Float32Array,
    positions: number[],
    vertexNormals: number[],
) => {
    const [p0, p1, p2] = triangle.map((v) => v * 3);
    const e1 = [0, 1, 2].map((axis) => vertices[p1 + axis] - vertices[p0 + axis]);
    const e2 = [0, 1, 2].map((axis) => vertices[p2 + axis] - vertices[p0 + axis]);
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const outward = [0, 1, 2].reduce(
        (sum, axis) => sum + cross[axis] * (normals[p0 + axis] + normals[p1 + axis] + normals[p2 + axis]),
        0,
    );
    for (const at of outward >= 0 ? [p0, p1, p2] : [p0, p2, p1])
        for (let axis = 0; axis < 3; axis++) {
            positions.push(vertices[at + axis]);
            vertexNormals.push(normals[at + axis]);
        }
};
