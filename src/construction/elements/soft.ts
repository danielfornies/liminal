import { Euler, Matrix4, Vector3 } from 'three';
import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { minus } from '../../shared/vectors';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/**
 * Soft furnishings: cushions that puff up between their seams, and cloth that rounds over an edge and hangs in
 * folds. Each piece takes its folds from where it stands in the chunk, not from the room's stream, so adding one
 * moves nothing else in the room.
 */

/** Rows of points over a surface, each row running across it: drawn smooth, its normals from its neighbours. */
type Grid = Vec3[][];

const difference = (grid: Grid, row: number, column: number, alongRow: boolean): Vec3 => {
    const last = alongRow ? grid[row].length - 1 : grid.length - 1;
    const index = alongRow ? column : row;
    const [before, after] = [Math.max(0, index - 1), Math.min(last, index + 1)];
    const a = alongRow ? grid[row][before] : grid[before][column];
    const b = alongRow ? grid[row][after] : grid[after][column];
    return minus(b, a);
};

/** The normal of a grid at a point: across its rows crossed with along them, flipped if `inward`. */
const normalAt = (grid: Grid, row: number, column: number, inward: boolean): Vec3 => {
    const [ax, ay, az] = difference(grid, row, column, false);
    const [bx, by, bz] = difference(grid, row, column, true);
    const normal: Vec3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const length = Math.hypot(...normal) || 1;
    const sign = inward ? -1 : 1;
    return [(normal[0] / length) * sign, (normal[1] / length) * sign, (normal[2] / length) * sign];
};

/** Draws a grid as smooth quads, its texture laid flat by `flat`, the point's place on the unfolded cloth. */
const drawGrid = (mesh: MeshBatcher, input: SlotInput, grid: Grid, flat: Grid, inward = false): void => {
    const normals = grid.map((row, i) => row.map((_, j) => normalAt(grid, i, j, inward)));
    const uvOf = (i: number, j: number) => mesh.planarUvOf(input, flat[i][j], [0, 1, 0]);
    for (let i = 0; i < grid.length - 1; i++) {
        for (let j = 0; j < grid[i].length - 1; j++) {
            const corners: [number, number][] = [
                [i, j],
                [i, j + 1],
                [i + 1, j + 1],
                [i + 1, j],
            ];
            mesh.smoothQuad(
                input,
                corners.map(([a, b]) => grid[a][b]) as [Vec3, Vec3, Vec3, Vec3],
                corners.map(([a, b]) => normals[a][b]) as [Vec3, Vec3, Vec3, Vec3],
                corners.map(([a, b]) => uvOf(a, b)) as [Vec2, Vec2, Vec2, Vec2],
            );
        }
    }
};

/** `count + 1` steps from -1 to 1, closer together towards both ends, where a soft shape curves most. */
const easedSteps = (count: number): number[] =>
    Array.from({ length: count + 1 }, (_, i) => Math.sin(((i / count) * 2 - 1) * (Math.PI / 2)));

/** Turns a cushion drawn puffing along y so it puffs along `thinnest` instead, and its other two sizes follow. */
const facingThinnest = (thinnest: number): Matrix4 =>
    thinnest === 0
        ? new Matrix4().makeRotationZ(-Math.PI / 2)
        : thinnest === 2
          ? new Matrix4().makeRotationX(Math.PI / 2)
          : new Matrix4();

/**
 * A cushion or pillow centred on `center`, turned by `rotation` as {@link MeshBatcher.orientedBox} turns a box
 * of the same `size`: two faces that puff out along its thinnest size between the seams round its edge, their
 * middles drawn in a little so its corners stand out.
 */
export const drawCushion = (
    mesh: MeshBatcher,
    input: SlotInput,
    center: Vec3,
    size: Vec3,
    rotation: Vec3 = [0, 0, 0],
): void => {
    const thinnest = size.indexOf(Math.min(...size));
    // The sizes {@link facingThinnest} turns the cushion's own x and z onto.
    const [across, along] = [
        [size[1], size[2]],
        [size[0], size[2]],
        [size[0], size[1]],
    ][thinnest];
    const turn = new Matrix4()
        .makeRotationFromEuler(new Euler(...rotation))
        .multiply(facingThinnest(thinnest))
        .setPosition(...center);
    const point = new Vector3();
    const steps = easedSteps(mesh.segments(8, 4));
    const face = (facing: 1 | -1): Grid =>
        steps.map((v) =>
            steps.map((u) => {
                const puff = Math.sqrt((1 - Math.abs(u) ** 3) * (1 - Math.abs(v) ** 3));
                point
                    .set(
                        (across / 2) * u * (1 - 0.07 * (1 - v * v)),
                        facing * (size[thinnest] / 2) * puff,
                        (along / 2) * v * (1 - 0.07 * (1 - u * u)),
                    )
                    .applyMatrix4(turn);
                return [point.x, point.y, point.z];
            }),
        );
    const flat = steps.map((v) => steps.map((u): Vec3 => [(across / 2) * u, 0, (along / 2) * v]));
    drawGrid(mesh, input, face(1), flat);
    drawGrid(mesh, input, face(-1), flat, true);
};

/** Cloth laid over a level top: how long it hangs past each side, how round it falls over the edge. */
export type Drape = {
    top: Rect;
    height: number;
    /** Metres of cloth past each side that hangs; a side left out ends at the top's edge. */
    hang: Partial<Record<Side, number>>;
    /** The radius it rounds over the top's edges with. */
    shoulder: number;
    /** How far its folds stand out where it hangs lowest, in metres. */
    folds: number;
    /** How high a padded cloth, a quilt, rises over the middle of the top. */
    puff?: number;
};

/** Where cloth `along` metres past an edge lies, out from it and down: round the shoulder, then straight down. */
const fall = (along: number, shoulder: number): [number, number] => {
    const arc = (Math.PI / 2) * shoulder;
    if (along <= arc) return [shoulder * Math.sin(along / shoulder), shoulder * (1 - Math.cos(along / shoulder))];

    return [shoulder, shoulder + along - arc];
};

/** Steps across one axis of the cloth, from its edge past `from` to its edge past `to`: finer where it hangs. */
const clothSteps = (
    mesh: MeshBatcher,
    [from, to]: [number, number],
    [before, after]: [number, number],
    puff: boolean,
) => {
    const span = (start: number, end: number, wanted: number) => {
        const count = mesh.segments(wanted, 2);
        return Array.from({ length: count }, (_, i) => start + ((end - start) * i) / count);
    };
    return [
        ...(before > 0 ? span(from - before, from, 6) : []),
        ...span(from, to, puff ? 8 : 3),
        ...(after > 0 ? span(to, to + after, 6) : []),
        to + after,
    ];
};

/**
 * Cloth over a level top, a bedspread or a tablecloth or a towel over a rail: flat, or puffed if quilted, over
 * the top, rounding over its edges and hanging down its sides in folds that deepen towards the hem. At the
 * corners it falls in a cone.
 */
export const drawDrape = (mesh: MeshBatcher, input: SlotInput, drape: Drape): void => {
    const { top, height, hang, shoulder, folds, puff = 0 } = drape;
    const [west, east, north, south] = [hang.w ?? 0, hang.e ?? 0, hang.n ?? 0, hang.s ?? 0];
    const xs = clothSteps(mesh, [top.x0, top.x1], [west, east], puff > 0);
    const zs = clothSteps(mesh, [top.z0, top.z1], [north, south], puff > 0);
    const origin = mesh.toChunk([(top.x0 + top.x1) / 2, height, (top.z0 + top.z1) / 2]);
    const phases = [0, 1, 2].map(
        (wave) => hashUnit(Math.round(origin[0] * 100), Math.round(origin[2] * 100), wave) * Math.PI * 2,
    );
    const longest = Math.max(west, east, north, south, 0.01);
    const halfWidth = (top.x1 - top.x0) / 2;
    const halfDepth = (top.z1 - top.z0) / 2;
    const at = (x: number, z: number): Vec3 => {
        const edgeX = clamp(x, top.x0, top.x1);
        const edgeZ = clamp(z, top.z0, top.z1);
        const [overX, overZ] = [x - edgeX, z - edgeZ];
        const along = Math.hypot(overX, overZ);
        if (along < 1e-6) {
            const u = (x - (top.x0 + top.x1) / 2) / halfWidth;
            const v = (z - (top.z0 + top.z1) / 2) / halfDepth;
            const rise = puff * Math.sqrt(Math.max(0, (1 - Math.abs(u) ** 4) * (1 - Math.abs(v) ** 4)));
            return [x, height + rise, z];
        }
        const [outX, outZ] = [overX / along, overZ / along];
        const [out, down] = fall(along, shoulder);
        // Folds run down the cloth, so they vary along the edge it hangs from, and deepen as it hangs.
        const across = Math.abs(outX) * z + Math.abs(outZ) * x;
        const wave =
            0.6 * (0.5 + 0.5 * Math.sin(across * 17 + phases[0])) +
            0.4 * (0.5 + 0.5 * Math.sin(across * 31 + phases[1]));
        const depth = folds * smoothstep(0, longest, along - (Math.PI / 2) * shoulder) * wave;
        const hem = 0.25 * depth * Math.sin(across * 11 + phases[2]);
        return [edgeX + outX * (out + depth), height - down + hem, edgeZ + outZ * (out + depth)];
    };
    const grid = zs.map((z) => xs.map((x) => at(x, z)));
    const flat = zs.map((z) => xs.map((x): Vec3 => [x, height, z]));
    drawGrid(mesh, input, grid, flat);
};
