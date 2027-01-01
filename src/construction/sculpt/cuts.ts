import { joined as endToEnd } from '../../shared/arrays';
import { dot, lerp3 } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { SculptedMesh } from './surfaceNets';

/** The side of a plane a cut keeps: the points whose reach along `along` is at least `from`. */
export type Cut = { along: Vec3; from: number };

type Corner = { at: Vec3; normal: Vec3 };

const cornersOf = ({ positions, normals }: SculptedMesh): Corner[] =>
    Array.from({ length: positions.length / 3 }, (_, index) => ({
        at: [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]],
        normal: [normals[index * 3], normals[index * 3 + 1], normals[index * 3 + 2]],
    }));

const meshOf = (corners: readonly Corner[]): SculptedMesh => {
    const mesh = { positions: new Float32Array(corners.length * 3), normals: new Float32Array(corners.length * 3) };
    corners.forEach(({ at, normal }, index) => {
        mesh.positions.set(at, index * 3);
        mesh.normals.set(normal, index * 3);
    });
    return mesh;
};

/** The part of a flat polygon on the side `cut` keeps. */
const polygonWithin = (polygon: readonly Corner[], { along, from }: Cut): readonly Corner[] => {
    // Most of what is cut lies wholly to one side.
    if (polygon.every(({ at }) => dot(at, along) - from >= 0)) return polygon;

    return polygon.flatMap((corner, index) => {
        const next = polygon[(index + 1) % polygon.length];
        const [here, there] = [dot(corner.at, along) - from, dot(next.at, along) - from];
        const kept = here >= 0 ? [corner] : [];
        if (here >= 0 === there >= 0) return kept;

        const share = here / (here - there);
        return [...kept, { at: lerp3(corner.at, next.at, share), normal: lerp3(corner.normal, next.normal, share) }];
    });
};

/** Whether a triangle, whose corners begin at `start`, lies wholly within `cuts`, wholly outside one of them, or is cut by them. */
const sideOf = (positions: Float32Array, start: number, cuts: readonly Cut[]): 'within' | 'outside' | 'cut' => {
    let isWithin = true;
    for (const { along, from } of cuts) {
        let kept = 0;
        for (let at = start; at < start + 9; at += 3) {
            const reach = positions[at] * along[0] + positions[at + 1] * along[1] + positions[at + 2] * along[2];
            if (reach - from >= 0) kept++;
        }
        if (!kept) return 'outside';
        if (kept < 3) isWithin = false;
    }
    return isWithin ? 'within' : 'cut';
};

/** What `cuts` leave of a triangle whose corners begin at `start`, as a flat polygon. */
const polygonAt = ({ positions, normals }: SculptedMesh, start: number, cuts: readonly Cut[]): readonly Corner[] =>
    cuts.reduce<readonly Corner[]>(
        polygonWithin,
        [start, start + 3, start + 6].map((at) => ({
            at: [positions[at], positions[at + 1], positions[at + 2]],
            normal: [normals[at], normals[at + 1], normals[at + 2]],
        })),
    );

/** What is left of `mesh` once cut clean along each of `cuts`. Its cut sides stay open. */
export const cutTo = (mesh: SculptedMesh, cuts: readonly Cut[]): SculptedMesh => {
    const kept = { positions: [] as number[], normals: [] as number[] };
    for (let start = 0; start < mesh.positions.length; start += 9) {
        const side = sideOf(mesh.positions, start, cuts);
        if (side === 'outside') continue;

        if (side === 'within') {
            for (let at = start; at < start + 9; at++) {
                kept.positions.push(mesh.positions[at]);
                kept.normals.push(mesh.normals[at]);
            }
            continue;
        }
        const polygon = polygonAt(mesh, start, cuts);
        for (let corner = 2; corner < polygon.length; corner++)
            for (const { at, normal } of [polygon[0], polygon[corner - 1], polygon[corner]]) {
                kept.positions.push(...at);
                kept.normals.push(...normal);
            }
    }
    return { positions: new Float32Array(kept.positions), normals: new Float32Array(kept.normals) };
};

/** How many triangles {@link cutTo} would leave of `mesh`. */
export const trianglesWithin = (mesh: SculptedMesh, cuts: readonly Cut[]): number => {
    let count = 0;
    for (let start = 0; start < mesh.positions.length; start += 9) {
        const side = sideOf(mesh.positions, start, cuts);
        if (side === 'within') count++;
        else if (side === 'cut') count += Math.max(0, polygonAt(mesh, start, cuts).length - 2);
    }
    return count;
};

/** All of `meshes` as one. */
export const joined = (meshes: readonly SculptedMesh[]): SculptedMesh => ({
    positions: endToEnd(meshes.map(({ positions }) => positions)),
    normals: endToEnd(meshes.map(({ normals }) => normals)),
});

/** `mesh` laid `thickness` metres over itself, as a cloth or a strap lies on what it is cut to. */
export const laidOver = ({ positions, normals }: SculptedMesh, thickness: number): SculptedMesh => ({
    positions: positions.map((value, index) => value + normals[index] * thickness),
    normals,
});

/** The triangles of `mesh` whose middles `belongs` takes, and those it leaves. */
export const parted = (mesh: SculptedMesh, belongs: (middle: Vec3) => boolean): [SculptedMesh, SculptedMesh] => {
    const corners = cornersOf(mesh);
    const [taken, left]: [Corner[], Corner[]] = [[], []];
    for (let index = 0; index < corners.length; index += 3) {
        const own = corners.slice(index, index + 3);
        const middle = lerp3(lerp3(own[0].at, own[1].at, 0.5), own[2].at, 1 / 3);
        (belongs(middle) ? taken : left).push(...own);
    }
    return [meshOf(taken), meshOf(left)];
};

/** The largest piece of `mesh` that hangs together, without the crumbs a cut left loose. */
export const largestPiece = (mesh: SculptedMesh): SculptedMesh => {
    const corners = cornersOf(mesh);
    const names = new Map<string, number>();
    const points = corners.map(({ at }) => {
        const name = at.map((value) => Math.round(value * 1e4)).join();
        const point = names.get(name) ?? names.size;
        names.set(name, point);
        return point;
    });
    const parents = Array.from(names, (_, point) => point);
    const rootOf = (point: number): number => {
        let root = point;
        while (parents[root] !== root) {
            parents[root] = parents[parents[root]];
            root = parents[root];
        }
        return root;
    };
    for (let index = 0; index < points.length; index += 3)
        for (const other of [1, 2]) parents[rootOf(points[index + other])] = rootOf(points[index]);

    const counts = new Map<number, number>();
    for (const point of points) counts.set(rootOf(point), (counts.get(rootOf(point)) ?? 0) + 1);
    const [largest] = [...counts].reduce((most, next) => (next[1] > most[1] ? next : most), [0, 0]);
    return meshOf(corners.filter((_, index) => rootOf(points[index]) === largest));
};
