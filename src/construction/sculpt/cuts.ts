import type { Vec3 } from '../../types/geometry';
import type { SculptedMesh } from './surfaceNets';

/** The side of a plane a cut keeps: the points whose reach along `along` is at least `from`. */
export type Cut = { along: Vec3; from: number };

type Corner = { at: Vec3; normal: Vec3 };

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const between = (a: Vec3, b: Vec3, share: number): Vec3 => [
    a[0] + (b[0] - a[0]) * share,
    a[1] + (b[1] - a[1]) * share,
    a[2] + (b[2] - a[2]) * share,
];

const cornersOf = ({ positions, normals }: SculptedMesh): Corner[] =>
    Array.from({ length: positions.length / 3 }, (_, index) => ({
        at: [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]],
        normal: [normals[index * 3], normals[index * 3 + 1], normals[index * 3 + 2]],
    }));

const meshOf = (corners: readonly Corner[]): SculptedMesh => ({
    positions: new Float32Array(corners.flatMap(({ at }) => at)),
    normals: new Float32Array(corners.flatMap(({ normal }) => normal)),
});

/** The part of a flat polygon on the side `cut` keeps. */
const polygonWithin = (polygon: readonly Corner[], { along, from }: Cut): Corner[] =>
    polygon.flatMap((corner, index) => {
        const next = polygon[(index + 1) % polygon.length];
        const [here, there] = [dot(corner.at, along) - from, dot(next.at, along) - from];
        const kept = here >= 0 ? [corner] : [];
        if (here >= 0 === there >= 0) return kept;

        const share = here / (here - there);
        return [
            ...kept,
            { at: between(corner.at, next.at, share), normal: between(corner.normal, next.normal, share) },
        ];
    });

/** What is left of `mesh` once cut clean along each of `cuts`. Its cut sides stay open. */
export const cutTo = (mesh: SculptedMesh, cuts: readonly Cut[]): SculptedMesh => {
    const corners = cornersOf(mesh);
    const kept: Corner[] = [];
    for (let index = 0; index < corners.length; index += 3) {
        const polygon = cuts.reduce<Corner[]>(polygonWithin, corners.slice(index, index + 3));
        for (let corner = 2; corner < polygon.length; corner++)
            kept.push(polygon[0], polygon[corner - 1], polygon[corner]);
    }
    return meshOf(kept);
};

/** All of `meshes` as one. */
export const joined = (meshes: readonly SculptedMesh[]): SculptedMesh => meshOf(meshes.flatMap(cornersOf));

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
        const middle = between(between(own[0].at, own[1].at, 0.5), own[2].at, 1 / 3);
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
