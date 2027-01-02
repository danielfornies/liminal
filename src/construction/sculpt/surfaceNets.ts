import { lerp } from '../../shared/math';
import { type Field, type Focus, padded, type Solid } from './sdf';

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

type Meshed = Pick<Solid, 'field' | 'focus'>;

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
    /**
     * Whether the slopes of the surface are told from four points round each vertex rather than six: a third less to work
     * out, and no different to see on a surface as rough as rock.
     */
    isRough?: boolean;
};

/**
 * Meshes a solid by surface nets: samples its field on a grid of `cell`-sized cubes, puts one vertex in
 * each cube the surface crosses, and joins those vertices across every grid edge the surface cuts. Normals
 * come from the field's gradient, so even a coarse mesh shades as smoothly as the solid it stands for.
 */
export const meshSolid = (solid: Solid, cell: number): SculptedMesh => {
    const [min, max] = padded(solid, cell * 2);
    const counts = [0, 1, 2].map((axis) => Math.max(2, Math.ceil((max[axis] - min[axis]) / cell) + 1));
    return meshOn(solid, { origin: min, counts: [counts[0], counts[1], counts[2]], cell });
};

/** Meshes the surface of `field` on `lattice`, as {@link meshSolid} does on a lattice round a solid. */
export const meshField = (field: Field, lattice: Lattice): SculptedMesh => meshOn({ field }, lattice);

/** A number for each narrowing of a solid (see {@link Focus}). */
let turns = 0;

const meshOn = (solid: Meshed, { origin, counts, cell, keeps, isRough = false }: Lattice): SculptedMesh => {
    const grid: Grid = { values: sampleGrid(solid, origin, counts, cell), origin, n: counts, cell };
    const { vertices, vertexOf } = placeVertices(grid);
    const normals = isRough ? roughNormals(solid.field, vertices, cell * 0.5) : gradientNormals(solid, vertices, grid);
    solid.focus?.widen();
    const quads = joinedQuads(grid, vertexOf, keeps);
    // Two triangles a quad, of three corners of three numbers.
    const mesh = { positions: new Float32Array(quads.length * 4.5), normals: new Float32Array(quads.length * 4.5) };
    for (let index = 0; index < quads.length; index += 4) {
        const a = quads[index];
        const b = quads[index + 1];
        const c = quads[index + 2];
        const d = quads[index + 3];
        const at = index * 4.5;
        // Split along its shorter diagonal, which follows the curve of the surface more closely.
        if (squaredBetween(vertices, a, c) <= squaredBetween(vertices, b, d)) {
            putTriangle(mesh, at, vertices, normals, a, b, c);
            putTriangle(mesh, at + 9, vertices, normals, a, c, d);
        } else {
            putTriangle(mesh, at, vertices, normals, a, b, d);
            putTriangle(mesh, at + 9, vertices, normals, b, c, d);
        }
    }
    return mesh;
};

/** One vertex per cube the surface passes through, at the mean of where it crosses the cube's edges. */
const placeVertices = ({ values, origin, n, cell }: Grid) => {
    const [nx, ny, nz] = n;
    const vertexOf = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const vertices: number[] = [];
    const cornerValues = new Float32Array(8);
    const cornerOffsets = corners.map(([di, dj, dk]) => di + nx * (dj + ny * dk));
    for (let k = 0; k < nz - 1; k++)
        for (let j = 0; j < ny - 1; j++)
            for (let i = 0; i < nx - 1; i++) {
                const first = i + nx * (j + ny * k);
                let inside = 0;
                for (let c = 0; c < 8; c++) if (values[first + cornerOffsets[c]] < 0) inside++;
                if (inside === 0 || inside === 8) continue;

                for (let c = 0; c < 8; c++) cornerValues[c] = values[first + cornerOffsets[c]];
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

/** How many cells a block spans each way when the slopes of the surface are taken, one narrowed block at a time. */
const slopeBlock = 2;

/** The field's unit gradient at every vertex, by central differences half a cell apart. */
const gradientNormals = (solid: Meshed, vertices: readonly number[], { origin, n, cell }: Grid): Float32Array => {
    const normals = new Float32Array(vertices.length);
    const step = cell * 0.5;
    if (!solid.focus) {
        for (let v = 0; v < vertices.length; v += 3) putNormal(normals, solid.field, vertices, v, step);
        return normals;
    }
    const blocks = new Map<number, number[]>();
    for (let v = 0; v < vertices.length; v += 3) {
        const [i, j, k] = [0, 1, 2].map((axis) =>
            Math.floor((vertices[v + axis] - origin[axis]) / (cell * slopeBlock)),
        );
        const block = i + n[0] * (j + n[1] * k);
        const own = blocks.get(block);
        if (own) own.push(v);
        else blocks.set(block, [v]);
    }
    for (const own of blocks.values()) {
        narrowTo(solid.focus, vertices, own, step);
        for (const v of own) putNormal(normals, solid.field, vertices, v, step);
    }
    return normals;
};

/** The field's unit gradient at every vertex, from the corners of a tetrahedron `step` round it. */
const roughNormals = (field: Field, vertices: readonly number[], step: number): Float32Array => {
    const normals = new Float32Array(vertices.length);
    for (let v = 0; v < vertices.length; v += 3) {
        const x = vertices[v];
        const y = vertices[v + 1];
        const z = vertices[v + 2];
        const a = field(x + step, y - step, z - step);
        const b = field(x - step, y - step, z + step);
        const c = field(x - step, y + step, z - step);
        const d = field(x + step, y + step, z + step);
        const gx = a - b - c + d;
        const gy = -a - b + c + d;
        const gz = -a + b - c + d;
        const length = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        normals[v] = gx / length;
        normals[v + 1] = gy / length;
        normals[v + 2] = gz / length;
    }
    return normals;
};

/** Narrows a solid to the middle of the vertices that begin at `own`, and `margin` round them. */
const narrowTo = (focus: Focus, vertices: readonly number[], own: readonly number[], margin: number): void => {
    const low = [0, 1, 2].map((axis) =>
        own.reduce((least, v) => Math.min(least, vertices[v + axis]), Number.POSITIVE_INFINITY),
    );
    const high = [0, 1, 2].map((axis) =>
        own.reduce((most, v) => Math.max(most, vertices[v + axis]), Number.NEGATIVE_INFINITY),
    );
    const [x, y, z] = low.map((value, axis) => (value + high[axis]) / 2);
    focus.narrow(x, y, z, Math.hypot(high[0] - x, high[1] - y, high[2] - z) + margin * 1.01, ++turns);
};

const putNormal = (normals: Float32Array, field: Field, vertices: readonly number[], v: number, step: number): void => {
    const [x, y, z] = [vertices[v], vertices[v + 1], vertices[v + 2]];
    const gx = field(x + step, y, z) - field(x - step, y, z);
    const gy = field(x, y + step, z) - field(x, y - step, z);
    const gz = field(x, y, z + step) - field(x, y, z - step);
    const length = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    normals[v] = gx / length;
    normals[v + 1] = gy / length;
    normals[v + 2] = gz / length;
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

/** The quads across every grid edge the surface cuts, four vertices each, one after another. */
const joinedQuads = (grid: Grid, vertexOf: Int32Array, keeps: Lattice['keeps']): number[] => {
    const quads: number[] = [];
    crossedEdges.forEach(({ along, around }, axis) => {
        addQuadsAlong(quads, grid, vertexOf, along, around, axis, keeps);
    });
    return quads;
};

const addQuadsAlong = (
    quads: number[],
    { values, n, origin, cell }: Grid,
    vertexOf: Int32Array,
    [ai, aj, ak]: number[],
    around: number[][],
    axis: number,
    keeps: Lattice['keeps'],
): void => {
    const [nx, ny, nz] = n;
    const ahead = ai + nx * (aj + ny * ak);
    const [o0, o1, o2, o3] = around.map(([di, dj, dk]) => di + (nx - 1) * (dj + (ny - 1) * dk));
    for (let k = 1 - ak; k < nz - 1; k++)
        for (let j = 1 - aj; j < ny - 1; j++)
            for (let i = 1 - ai; i < nx - 1; i++) {
                const point = i + nx * (j + ny * k);
                if (values[point] < 0 === values[point + ahead] < 0) continue;

                if (keeps && !keeps([origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell], axis)) continue;

                const cube = i + (nx - 1) * (j + (ny - 1) * k);
                const a = vertexOf[cube + o0];
                const b = vertexOf[cube + o1];
                const c = vertexOf[cube + o2];
                const d = vertexOf[cube + o3];
                if (a >= 0 && b >= 0 && c >= 0 && d >= 0) quads.push(a, b, c, d);
            }
};

/** The distance between two vertices, squared. */
const squaredBetween = (vertices: readonly number[], p: number, q: number): number => {
    const dx = vertices[p * 3] - vertices[q * 3];
    const dy = vertices[p * 3 + 1] - vertices[q * 3 + 1];
    const dz = vertices[p * 3 + 2] - vertices[q * 3 + 2];
    return dx * dx + dy * dy + dz * dz;
};

/** How many grid points a block spans each way when deciding whether the surface can pass through it. */
const blockSize = 4;

/**
 * The field at every point of an `n`-point grid from `origin`, `cell` apart. Blocks of points lying well
 * clear of the surface take the value at their middle, which has the right sign, without sampling each
 * point: only points near the surface need their true distance, and most of a figure's box is empty air.
 */
const sampleGrid = (solid: Meshed, origin: readonly number[], n: readonly number[], cell: number): Float32Array => {
    const grid: Grid = { values: new Float32Array(n[0] * n[1] * n[2]), origin, n, cell };
    for (let k0 = 0; k0 < n[2]; k0 += blockSize)
        for (let j0 = 0; j0 < n[1]; j0 += blockSize)
            for (let i0 = 0; i0 < n[0]; i0 += blockSize) sampleBlock(solid, grid, [i0, j0, k0]);
    return grid.values;
};

/** Fills the block of `grid` whose lowest point is `start`, sampling each point only near the surface. */
const sampleBlock = ({ field, focus }: Meshed, { values, origin, n, cell }: Grid, start: readonly number[]) => {
    const [nx, ny] = n;
    const [ox, oy, oz] = origin;
    const [i0, j0, k0] = start;
    const [i1, j1, k1] = start.map((first, axis) => Math.min(first + blockSize, n[axis]));
    const half = [i1 - 1 - i0, j1 - 1 - j0, k1 - 1 - k0].map((count) => (count * cell) / 2);
    const radius = Math.hypot(half[0], half[1], half[2]);
    const at = [ox + i0 * cell + half[0], oy + j0 * cell + half[1], oz + k0 * cell + half[2]] as const;
    const middle = focus ? focus.narrow(...at, radius * 1.01, ++turns) : field(...at);
    // Generous, since blended and warped fields only roughly bound the true distance.
    const clear = Math.abs(middle) > radius * 1.6 + cell * 2;
    for (let k = k0; k < k1; k++)
        for (let j = j0; j < j1; j++)
            for (let i = i0; i < i1; i++)
                values[i + nx * (j + ny * k)] = clear ? middle : field(ox + i * cell, oy + j * cell, oz + k * cell);
};

/**
 * Puts a triangle of mesh vertices into `mesh` from `at`, wound to face the way the field's gradient points out of the
 * solid.
 */
const putTriangle = (
    mesh: SculptedMesh,
    at: number,
    vertices: readonly number[],
    normals: Float32Array,
    a: number,
    b: number,
    c: number,
): void => {
    const p0 = a * 3;
    const p1 = b * 3;
    const p2 = c * 3;
    const ux = vertices[p1] - vertices[p0];
    const uy = vertices[p1 + 1] - vertices[p0 + 1];
    const uz = vertices[p1 + 2] - vertices[p0 + 2];
    const vx = vertices[p2] - vertices[p0];
    const vy = vertices[p2 + 1] - vertices[p0 + 1];
    const vz = vertices[p2 + 2] - vertices[p0 + 2];
    const outward =
        (uy * vz - uz * vy) * (normals[p0] + normals[p1] + normals[p2]) +
        (uz * vx - ux * vz) * (normals[p0 + 1] + normals[p1 + 1] + normals[p2 + 1]) +
        (ux * vy - uy * vx) * (normals[p0 + 2] + normals[p1 + 2] + normals[p2 + 2]);
    const [second, third] = outward >= 0 ? [p1, p2] : [p2, p1];
    for (let axis = 0; axis < 3; axis++) {
        mesh.positions[at + axis] = vertices[p0 + axis];
        mesh.positions[at + 3 + axis] = vertices[second + axis];
        mesh.positions[at + 6 + axis] = vertices[third + axis];
        mesh.normals[at + axis] = normals[p0 + axis];
        mesh.normals[at + 3 + axis] = normals[second + axis];
        mesh.normals[at + 6 + axis] = normals[third + axis];
    }
};
