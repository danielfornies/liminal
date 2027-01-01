/**
 * The work of `import.ts` on a scan's mesh: reading it from an OBJ, STL, FBX or glTF file, simplifying it, measuring
 * its distance field, and drawing a quick picture of it to check how it stands.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
    BufferAttribute,
    BufferGeometry,
    DoubleSide,
    Euler,
    Matrix3,
    Matrix4,
    type Mesh as MeshObject,
    type Object3D,
    Quaternion,
    Ray,
    Vector3,
} from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshBVH } from 'three-mesh-bvh';

/** A mesh of triangles over shared vertices. */
export type Mesh = { positions: Float32Array; indices: Uint32Array };

type Vec3 = [number, number, number];

/** Reads the vertices and faces of an OBJ file, fanning any face of more than three corners into triangles. */
const readObj = (file: string): Mesh => {
    const text = readFileSync(file, 'latin1');
    const positions: number[] = [];
    const indices: number[] = [];
    let start = 0;
    while (start < text.length) {
        let end = text.indexOf('\n', start);
        if (end < 0) end = text.length;
        if (text.charCodeAt(start) === 118 && text.charCodeAt(start + 1) === 32) {
            const [, x, y, z] = text.slice(start, end).trim().split(/\s+/);
            positions.push(+x, +y, +z);
        } else if (text.charCodeAt(start) === 102 && text.charCodeAt(start + 1) === 32) {
            const corners = text
                .slice(start + 2, end)
                .trim()
                .split(/\s+/)
                .map((corner) => {
                    const index = Number.parseInt(corner, 10);
                    return index < 0 ? positions.length / 3 + index : index - 1;
                });
            for (let i = 1; i + 1 < corners.length; i++) indices.push(corners[0], corners[i], corners[i + 1]);
        }
        start = end + 1;
    }
    return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
};

/** Reads an STL file, binary or text, as loose triangles. */
const readStl = (file: string): Mesh => {
    const bytes = readFileSync(file);
    const count = bytes.readUInt32LE(80);
    if (84 + count * 50 === bytes.length) {
        const positions = new Float32Array(count * 9);
        for (let t = 0; t < count; t++)
            for (let v = 0; v < 9; v++) positions[t * 9 + v] = bytes.readFloatLE(84 + t * 50 + 12 + v * 4);
        return { positions, indices: Uint32Array.from({ length: count * 3 }, (_, i) => i) };
    }
    const numbers = [...bytes.toString('latin1').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap((match) =>
        match.slice(1, 4).map(Number),
    );
    return {
        positions: Float32Array.from(numbers),
        indices: Uint32Array.from({ length: numbers.length / 3 }, (_, i) => i),
    };
};

type GltfNode = {
    mesh?: number;
    children?: number[];
    matrix?: number[];
    translation?: Vec3;
    rotation?: number[];
    scale?: Vec3;
};

type GltfPrimitive = { attributes: { POSITION: number; NORMAL: number; TEXCOORD_0: number }; indices: number };

/** As much of a glTF file as says where its triangles are. Component types: 5123 and 5125 whole numbers, 5126 a float. */
type Gltf = {
    accessors: { bufferView: number; byteOffset?: number; componentType: 5123 | 5125 | 5126; count: number }[];
    bufferViews: { buffer: number; byteOffset?: number; byteStride?: number }[];
    buffers: { uri: string }[];
    meshes: { primitives: GltfPrimitive[] }[];
    nodes: GltfNode[];
    scenes: { nodes: number[] }[];
    scene?: number;
};

/** The numbers a glTF accessor points at, `width` to an element: vertices' places, or triangles' corners. */
const readAccessor = (
    { accessors, bufferViews }: Gltf,
    buffers: Buffer[],
    index: number,
    width: 1 | 2 | 3,
): number[] => {
    const { bufferView, byteOffset = 0, componentType, count } = accessors[index];
    const view = bufferViews[bufferView];
    const buffer = buffers[view.buffer];
    const [bytes, read] = {
        5123: [2, (at: number) => buffer.readUInt16LE(at)] as const,
        5125: [4, (at: number) => buffer.readUInt32LE(at)] as const,
        5126: [4, (at: number) => buffer.readFloatLE(at)] as const,
    }[componentType];
    const start = (view.byteOffset ?? 0) + byteOffset;
    const stride = view.byteStride ?? bytes * width;
    return Array.from({ length: count * width }, (_, i) =>
        read(start + Math.floor(i / width) * stride + (i % width) * bytes),
    );
};

const matrixOf = ({ matrix, translation, rotation, scale }: GltfNode): Matrix4 =>
    matrix
        ? new Matrix4().fromArray(matrix)
        : new Matrix4().compose(
              new Vector3(...(translation ?? [0, 0, 0])),
              new Quaternion().fromArray(rotation ?? [0, 0, 0, 1]),
              new Vector3(...(scale ?? [1, 1, 1])),
          );

/** A piece of a glTF file's scene: where its node puts it, and the numbers of any of its parts. */
type GltfPiece = {
    primitive: GltfPrimitive;
    world: Matrix4;
    numbers: (accessor: number, width: 1 | 2 | 3) => number[];
};

/** Every piece of a glTF file's scene, read from the buffers beside it. */
const gltfPieces = (file: string): GltfPiece[] => {
    const gltf = JSON.parse(readFileSync(file, 'utf8')) as Gltf;
    const buffers = gltf.buffers.map(({ uri }) => readFileSync(join(dirname(file), basename(uri))));
    const numbers: GltfPiece['numbers'] = (accessor, width) => readAccessor(gltf, buffers, accessor, width);
    const piecesUnder = (id: number, parent: Matrix4): GltfPiece[] => {
        const node = gltf.nodes[id];
        const world = parent.clone().multiply(matrixOf(node));
        const own = node.mesh === undefined ? [] : gltf.meshes[node.mesh].primitives;
        return [
            ...own.map((primitive) => ({ primitive, world, numbers })),
            ...(node.children ?? []).flatMap((child) => piecesUnder(child, world)),
        ];
    };
    return gltf.scenes[gltf.scene ?? 0].nodes.flatMap((root) => piecesUnder(root, new Matrix4()));
};

/** Reads every mesh of a glTF file's scene, each set where its node puts it. */
const readGltf = (file: string): Mesh => {
    const positions: number[] = [];
    const indices: number[] = [];
    const point = new Vector3();
    for (const { primitive, world, numbers } of gltfPieces(file)) {
        const start = positions.length / 3;
        const places = numbers(primitive.attributes.POSITION, 3);
        for (let i = 0; i < places.length; i += 3)
            positions.push(...point.fromArray(places, i).applyMatrix4(world).toArray());
        for (const corner of numbers(primitive.indices, 1)) indices.push(start + corner);
    }
    return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
};

/** A mesh with the normals it was modelled with and where each vertex lies in its photograph, `v` running up it. */
export type WrappedMesh = Mesh & { normals: Float32Array; uvs: Float32Array };

/** Reads a glTF file's scene with what wraps its photograph round it. */
export const readWrapped = (file: string): WrappedMesh => {
    const { positions, indices } = readGltf(file);
    const normals: number[] = [];
    const uvs: number[] = [];
    const normal = new Vector3();
    for (const { primitive, world, numbers } of gltfPieces(file)) {
        const turn = new Matrix3().getNormalMatrix(world);
        const ways = numbers(primitive.attributes.NORMAL, 3);
        for (let i = 0; i < ways.length; i += 3)
            normals.push(...normal.fromArray(ways, i).applyNormalMatrix(turn).toArray());
        const places = numbers(primitive.attributes.TEXCOORD_0, 2);
        for (let i = 0; i < places.length; i += 2) uvs.push(places[i], 1 - places[i + 1]);
    }
    return { positions, indices, normals: Float32Array.from(normals), uvs: Float32Array.from(uvs) };
};

/** Triangles of a wrapped mesh simplified to about `triangles`, its edges, its shading and its photograph kept in place. */
export const wrappedLevel = async (
    { positions, normals, uvs, indices }: WrappedMesh,
    triangles: number,
): Promise<Uint32Array> => {
    await MeshoptSimplifier.ready;
    if (indices.length <= triangles * 3) return indices;

    const attributes = new Float32Array((positions.length / 3) * 5);
    for (let vertex = 0; vertex < positions.length / 3; vertex++) {
        attributes.set(normals.subarray(vertex * 3, vertex * 3 + 3), vertex * 5);
        attributes.set(uvs.subarray(vertex * 2, vertex * 2 + 2), vertex * 5 + 3);
    }
    const weights = [0.5, 0.5, 0.5, 1, 1];
    const [result] = MeshoptSimplifier.simplifyWithAttributes(
        indices,
        positions,
        3,
        attributes,
        5,
        weights,
        null,
        triangles * 3,
        1,
        // Seams in the picture may close up too, or a thing unwrapped in many pieces keeps nearly all of its triangles.
        ['Permissive'],
    );
    return result;
};

/** Every triangle under `root`, a model three.js has read, set where its parents put it. */
const trianglesUnder = (root: Object3D): Mesh => {
    const positions: number[] = [];
    const indices: number[] = [];
    const point = new Vector3();
    root.updateMatrixWorld(true);
    root.traverse((object) => {
        if (!('isMesh' in object)) return;

        const { geometry, matrixWorld } = object as MeshObject;
        const places = geometry.getAttribute('position');
        const start = positions.length / 3;
        for (let vertex = 0; vertex < places.count; vertex++)
            positions.push(...point.fromBufferAttribute(places, vertex).applyMatrix4(matrixWorld).toArray());
        const corners = geometry.getIndex()?.array ?? Array.from({ length: places.count }, (_, corner) => corner);
        for (const corner of corners) indices.push(start + corner);
    });
    return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
};

/** Reads a whole model in one file: an FBX, or a glTF packed by meshoptimizer. */
const readModel = async (file: string): Promise<Mesh> => {
    const bytes = readFileSync(file);
    const packed = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
    if (/\.fbx$/i.test(file)) return trianglesUnder(new FBXLoader().parse(packed, ''));

    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(packed, '');
    return trianglesUnder(scene);
};

export const readMesh = async (file: string): Promise<Mesh> => {
    if (/\.(fbx|glb)$/i.test(file)) return readModel(file);
    if (/\.gltf$/i.test(file)) return readGltf(file);

    return /\.stl$/i.test(file) ? readStl(file) : readObj(file);
};

/** Keeps only the vertices `indices` use, renumbered in the order they are first used. */
const compacted = (
    positions: Float32Array,
    ...lists: Uint32Array[]
): { positions: Float32Array; lists: Uint32Array[] } => {
    const remap = new Int32Array(positions.length / 3).fill(-1);
    const kept: number[] = [];
    const renumbered = lists.map((list) =>
        list.map((vertex) => {
            if (remap[vertex] < 0) {
                remap[vertex] = kept.length / 3;
                kept.push(positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]);
            }
            return remap[vertex];
        }),
    );
    return { positions: Float32Array.from(kept), lists: renumbered };
};

/** Joins vertices at the same place, and drops faces left with no area. */
export const welded = async ({ positions, indices }: Mesh): Promise<Mesh> => {
    await MeshoptSimplifier.ready;
    const remap = MeshoptSimplifier.generatePositionRemap(positions, 3);
    const joined: number[] = [];
    for (let t = 0; t < indices.length; t += 3) {
        const [a, b, c] = [remap[indices[t]], remap[indices[t + 1]], remap[indices[t + 2]]];
        if (a !== b && b !== c && a !== c) joined.push(a, b, c);
    }
    const { positions: kept, lists } = compacted(positions, Uint32Array.from(joined));
    return { positions: kept, indices: lists[0] };
};

/** The mesh simplified to about `triangles` triangles. */
export const simplified = async ({ positions, indices }: Mesh, triangles: number): Promise<Uint32Array> => {
    await MeshoptSimplifier.ready;
    if (indices.length <= triangles * 3) return indices;

    const [result] = MeshoptSimplifier.simplify(indices, positions, 3, triangles * 3, 1);
    return result;
};

/** The mesh simplified to `triangles` triangles, its vertices kept to those it still uses. */
export const reduced = async (mesh: Mesh, triangles: number): Promise<Mesh> => {
    const { positions, lists } = compacted(mesh.positions, await simplified(mesh, triangles));
    return { positions, indices: lists[0] };
};

/** Two levels of a mesh over the vertices of the finer, the coarser a quarter of its triangles. */
export const levels = async (mesh: Mesh, triangles: number) => {
    const fine = await simplified(mesh, triangles);
    const coarse = await simplified({ positions: mesh.positions, indices: fine }, Math.round(triangles / 4));
    const { positions, lists } = compacted(mesh.positions, fine, coarse);
    // Fine triangles in the order a GPU's cache likes, their vertices in the order those first use them.
    await MeshoptEncoder.ready;
    const reordered = Uint32Array.from(lists[0]);
    const [remap] = MeshoptEncoder.reorderMesh(reordered, true, false);
    const moved = new Float32Array(positions.length);
    remap.forEach((to, from) => moved.set(positions.subarray(from * 3, from * 3 + 3), to * 3));
    return { positions: moved, fine: reordered, coarse: lists[1].map((vertex) => remap[vertex]) };
};

export const boundsOf = (positions: Float32Array): [Vec3, Vec3] => {
    const min: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const max: Vec3 = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (let i = 0; i < positions.length; i++) {
        min[i % 3] = Math.min(min[i % 3], positions[i]);
        max[i % 3] = Math.max(max[i % 3], positions[i]);
    }
    return [min, max];
};

/** The mesh with its faces wound to face outwards: some scans are given away inside out, holding less than nothing. */
export const facingOut = ({ positions, indices }: Mesh): Mesh => {
    let volume = 0;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let t = 0; t < indices.length; t += 3) {
        a.fromArray(positions, indices[t] * 3);
        b.fromArray(positions, indices[t + 1] * 3);
        c.fromArray(positions, indices[t + 2] * 3);
        volume += a.dot(b.cross(c));
    }
    if (volume >= 0) return { positions, indices };

    return { positions, indices: indices.map((_, i) => indices[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]) };
};

/**
 * The mesh turned by `upright` (radians about x, y, z), then scaled to stand `height` tall with its feet on
 * y 0, centred over the origin.
 */
export const stoodUp = ({ positions, indices }: Mesh, upright: Vec3, height: number): Mesh => {
    const turn = new Matrix4().makeRotationFromEuler(new Euler(...upright, 'ZYX'));
    const turned = new Float32Array(positions.length);
    const point = new Vector3();
    for (let i = 0; i < positions.length; i += 3) point.fromArray(positions, i).applyMatrix4(turn).toArray(turned, i);
    const [min, max] = boundsOf(turned);
    const scale = height / (max[1] - min[1]);
    const centre = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    return { positions: turned.map((value, i) => (value - centre[i % 3]) * scale), indices };
};

/**
 * For each point of a grid, how many of six rays from it, along each axis both ways, cross the surface an odd
 * number of times, as they would from inside a closed surface. A hole in a scan spoils only the rays through
 * it. One ray along each line of the grid gives the crossings for every point on it.
 */
const insideVotes = (bvh: MeshBVH, origin: Vec3, counts: Vec3, cell: number): Uint8Array => {
    const [nx, ny, nz] = counts;
    const votes = new Uint8Array(nx * ny * nz);
    const ray = new Ray();
    for (let axis = 0; axis < 3; axis++) {
        const [u, v] = [0, 1, 2].filter((other) => other !== axis);
        for (let a = 0; a < counts[u]; a++)
            for (let b = 0; b < counts[v]; b++) {
                const start = [...origin] as Vec3;
                start[u] += a * cell;
                start[v] += b * cell;
                start[axis] -= cell;
                const direction: Vec3 = [0, 0, 0];
                direction[axis] = 1;
                ray.set(new Vector3(...start), new Vector3(...direction));
                const hits = (bvh.raycast(ray, DoubleSide) as { distance: number }[])
                    .map(({ distance }) => origin[axis] - cell + distance)
                    .sort((p, q) => p - q);
                for (let c = 0; c < counts[axis]; c++) {
                    const at = origin[axis] + c * cell;
                    const before = hits.filter((hit) => hit < at).length;
                    const point = [0, 0, 0];
                    point[axis] = c;
                    point[u] = a;
                    point[v] = b;
                    const index = point[0] + point[1] * nx + point[2] * nx * ny;
                    votes[index] += (before % 2) + ((hits.length - before) % 2);
                }
            }
    }
    return votes;
};

/**
 * Distances to the mesh's surface on a grid of `cell`-sized cubes round it, negative inside. Near the
 * surface its own facing says which side a point is on; further off, most of six rays (see {@link insideVotes}).
 */
export const distanceGrid = ({ positions, indices }: Mesh, cell: number, margin: number) => {
    const [min, max] = boundsOf(positions);
    const origin = min.map((value) => value - margin) as Vec3;
    const counts = max.map((value, axis) => Math.ceil((value + margin - origin[axis]) / cell) + 1) as Vec3;
    const [nx, ny, nz] = counts;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setIndex(new BufferAttribute(indices, 1));
    const bvh = new MeshBVH(geometry);
    const total = nx * ny * nz;
    const distances = new Float32Array(total);
    const facing = new Int8Array(total);
    const point = new Vector3();
    const target = { point: new Vector3(), distance: 0, faceIndex: 0 };
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let k = 0; k < nz; k++)
        for (let j = 0; j < ny; j++)
            for (let i = 0; i < nx; i++) {
                const index = i + j * nx + k * nx * ny;
                point.set(origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell);
                bvh.closestPointToPoint(point, target);
                distances[index] = target.distance;
                if (target.distance > cell * 0.5) continue;

                const face = target.faceIndex * 3;
                a.fromArray(positions, indices[face] * 3);
                b.fromArray(positions, indices[face + 1] * 3);
                c.fromArray(positions, indices[face + 2] * 3);
                const normal = b.sub(a).cross(c.sub(a));
                facing[index] = point.sub(target.point).dot(normal) < 0 ? -1 : 1;
            }
    const votes = insideVotes(bvh, origin, counts, cell);
    let inside = 0;
    for (let index = 0; index < total; index++) {
        const sign = facing[index] || (votes[index] >= 4 ? -1 : 1);
        distances[index] *= sign;
        if (sign < 0) inside++;
    }
    // A scan with next to no inside is an open shell, such as a mask: it is given a skin of its own.
    if (inside < total * 0.002)
        for (let index = 0; index < total; index++) distances[index] = Math.abs(distances[index]) - cell * 0.6;
    return { origin, cell, counts, distances };
};

/** Writes grey `pixels`, `width` by `height` and top row first, as a 24-bit BMP. */
const writeGreyBmp = (pixels: Uint8Array, width: number, height: number, file: string): void => {
    const row = Math.ceil((width * 3) / 4) * 4;
    const bmp = Buffer.alloc(54 + row * height);
    bmp.write('BM');
    bmp.writeUInt32LE(bmp.length, 2);
    bmp.writeUInt32LE(54, 10);
    bmp.writeUInt32LE(40, 14);
    bmp.writeInt32LE(width, 18);
    bmp.writeInt32LE(-height, 22);
    bmp.writeUInt16LE(1, 26);
    bmp.writeUInt16LE(24, 28);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) bmp.fill(pixels[y * width + x], 54 + y * row + x * 3, 54 + y * row + x * 3 + 3);
    writeFileSync(file, bmp);
};

/**
 * Writes a picture of the mesh as a BMP, seen from the front (along -z), the right side and above, shaded
 * by how squarely each face meets the eye, for checking which way a scan stands.
 */
export const drawLook = ({ positions, indices }: Mesh, file: string, size = 240): void => {
    const [min, max] = boundsOf(positions);
    const extent = Math.max(...max.map((value, axis) => value - min[axis]));
    // Each view: the axis across, the axis up, the axis towards the eye and which way it runs.
    const views: [number, number, number, number][] = [
        [0, 1, 2, 1],
        [2, 1, 0, -1],
        [0, 2, 1, 1],
    ];
    const width = size * views.length;
    const pixels = new Uint8Array(width * size).fill(40);
    views.forEach(([across, up, toward, sign], view) => {
        const depth = new Float32Array(size * size).fill(Number.NEGATIVE_INFINITY);
        const corner = (vertex: number): Vec3 => {
            const at = (axis: number) => positions[vertex * 3 + axis];
            const u = ((sign > 0 ? at(across) - min[across] : max[across] - at(across)) / extent) * (size - 1);
            const v =
                view === 2
                    ? ((at(up) - min[up]) / extent) * (size - 1)
                    : size - 1 - ((at(up) - min[up]) / extent) * (size - 1);
            return [u, v, (view === 2 ? 1 : sign) * at(toward)];
        };
        for (let t = 0; t < indices.length; t += 3) {
            const [p, q, r] = [corner(indices[t]), corner(indices[t + 1]), corner(indices[t + 2])];
            const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
            if (!area) continue;

            const vertex = (n: number) => new Vector3().fromArray(positions, indices[t + n] * 3);
            const normal = vertex(1)
                .sub(vertex(0))
                .cross(vertex(2).sub(vertex(0)))
                .normalize();
            const shade = 60 + 190 * Math.abs(normal.getComponent(toward));
            const [x0, x1] = [
                Math.max(0, Math.floor(Math.min(p[0], q[0], r[0]))),
                Math.min(size - 1, Math.ceil(Math.max(p[0], q[0], r[0]))),
            ];
            const [y0, y1] = [
                Math.max(0, Math.floor(Math.min(p[1], q[1], r[1]))),
                Math.min(size - 1, Math.ceil(Math.max(p[1], q[1], r[1]))),
            ];
            for (let y = y0; y <= y1; y++)
                for (let x = x0; x <= x1; x++) {
                    const w0 = ((q[0] - x) * (r[1] - y) - (q[1] - y) * (r[0] - x)) / area;
                    const w1 = ((r[0] - x) * (p[1] - y) - (r[1] - y) * (p[0] - x)) / area;
                    const w2 = 1 - w0 - w1;
                    if (w0 < 0 || w1 < 0 || w2 < 0) continue;

                    const d = w0 * p[2] + w1 * q[2] + w2 * r[2];
                    if (d <= depth[y * size + x]) continue;

                    depth[y * size + x] = d;
                    pixels[y * width + view * size + x] = shade;
                }
        }
    });
    writeGreyBmp(pixels, width, size, file);
};
