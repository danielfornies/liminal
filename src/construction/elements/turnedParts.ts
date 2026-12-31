import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween } from '../../shared/geometry';
import { turnRound } from '../../shared/math';
import { cross, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/** What wheels and fans are made of: rims turned to a profile about any axis, and thin plate bent to a shape. */

/** What a wheel turns about: its middle, and the axis its shaft runs along. */
export type Hub = { center: Vec3; axis: 'x' | 'y' | 'z' };

/** The two directions across a wheel, by its axis, and the one along its shaft. */
const across = {
    x: [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
    ],
    y: [
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
    ],
    z: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ],
} as const satisfies Record<Hub['axis'], readonly [Vec3, Vec3, Vec3]>;

/** Directions at `angle` round a hub: out from its middle, onwards round it, and along its shaft. */
const directionsAt = ({ axis }: Hub, angle: number): { out: Vec3; onwards: Vec3; along: Vec3 } => {
    const [u, v, along] = across[axis];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return { out: plus(times(u, cos), v, sin), onwards: plus(times(u, -sin), v, cos), along };
};

/** The point `reach` out from the middle of a hub at `angle` round it, and `along` its shaft. */
export const roundHub = (hub: Hub, angle: number, reach: number, along = 0): Vec3 => {
    const directions = directionsAt(hub, angle);
    return plus(plus(hub.center, directions.out, reach), directions.along, along);
};

/**
 * A rim turned about a hub: `profile` lists its `[radius, along the shaft]` corners. Its faces look to the right of the
 * way it is traced, so an outer face runs up the shaft and an inner one down it. Each face is round but keeps its edges
 * sharp, for two triangles a piece, where a ring of boxes takes twelve.
 */
export const drawRim = (
    mesh: MeshBatcher,
    material: SlotInput,
    hub: Hub,
    profile: readonly Vec2[],
    segments: number,
): void => {
    const pieces = mesh.segments(segments, 8);
    const rounds = Array.from({ length: pieces + 1 }, (_, piece) => directionsAt(hub, (piece / pieces) * turnRound));
    const at = (piece: number, [reach, along]: Vec2): Vec3 =>
        plus(plus(hub.center, rounds[piece].out, reach), rounds[piece].along, along);
    for (let face = 1; face < profile.length; face++) {
        const [from, to] = [profile[face - 1], profile[face]];
        const long = distanceBetween(from, to);
        const [outwards, onwards] = [(to[1] - from[1]) / long, (from[0] - to[0]) / long];
        const normal = (piece: number) => plus(times(rounds[piece].out, outwards), rounds[piece].along, onwards);
        for (let piece = 0; piece < pieces; piece++) {
            const [here, next] = [normal(piece), normal(piece + 1)];
            mesh.smoothQuad(
                material,
                [at(piece, from), at(piece + 1, from), at(piece + 1, to), at(piece, to)],
                [here, next, next, here],
            );
        }
    }
};

/**
 * Thin plate or cloth through rows of points, as many to each row, shaded smooth and seen from both sides, its other
 * side in `back` if that is another material.
 */
export const drawPlate = (
    mesh: MeshBatcher,
    material: MaterialKey,
    rows: readonly (readonly Vec3[])[],
    { back = material, isOneSided = false }: { back?: MaterialKey; isOneSided?: boolean } = {},
): void => {
    const near = (row: number, column: number): Vec3 =>
        rows[Math.min(rows.length - 1, Math.max(0, row))][Math.min(rows[0].length - 1, Math.max(0, column))];
    const normals = rows.map((points, row) =>
        points.map((_, column) =>
            unit(
                cross(
                    minus(near(row, column + 1), near(row, column - 1)),
                    minus(near(row + 1, column), near(row - 1, column)),
                ),
            ),
        ),
    );
    const facing = normals[rows.length >> 1][rows[0].length >> 1];
    const uvsOf = (stuff: MaterialKey) =>
        rows.map((points) => points.map((point) => mesh.planarUvOf(stuff, point, facing)));
    const sides = [
        { stuff: material, turned: 1, uvs: uvsOf(material) },
        ...(isOneSided ? [] : [{ stuff: back, turned: -1, uvs: uvsOf(back) }]),
    ];
    for (let row = 1; row < rows.length; row++)
        for (let column = 1; column < rows[0].length; column++) {
            const corner = <T>(grid: readonly (readonly T[])[]): [T, T, T, T] => [
                grid[row - 1][column - 1],
                grid[row - 1][column],
                grid[row][column],
                grid[row][column - 1],
            ];
            for (const { stuff, turned, uvs } of sides) {
                const [a, b, c, d] = corner(normals).map((normal) => times(normal, turned));
                mesh.smoothQuad(stuff, corner(rows), [a, b, c, d], corner(uvs));
            }
        }
};

/** Where a blade is `reach` out from its hub: how broad it is there, and how steeply pitched, in radians. */
export type BladeSection = { reach: number; chord: number; pitch: number };

/**
 * A blade of bent plate standing out from a hub at `angle`, twisted from section to section and hollowed across by
 * `camber`, a share of its breadth. `along` is how far along the shaft it stands.
 */
export const drawBlade = (
    mesh: MeshBatcher,
    material: MaterialKey,
    hub: Hub,
    angle: number,
    sections: readonly BladeSection[],
    {
        camber = 0.08,
        along = 0,
        strips = 2,
        back,
    }: { camber?: number; along?: number; strips?: number; back?: MaterialKey } = {},
): void => {
    const { onwards, along: shaft } = directionsAt(hub, angle);
    drawPlate(
        mesh,
        material,
        sections.map(({ reach, chord, pitch }) => {
            const [cos, sin] = [Math.cos(pitch), Math.sin(pitch)];
            const middle = roundHub(hub, angle, reach, along);
            return Array.from({ length: strips + 1 }, (_, strip) => {
                const share = strip / strips - 0.5;
                const hollow = chord * camber * (1 - 4 * share * share);
                return plus(
                    plus(middle, onwards, chord * share * cos - hollow * sin),
                    shaft,
                    chord * share * sin + hollow * cos,
                );
            });
        }),
        { back },
    );
};
