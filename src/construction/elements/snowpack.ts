import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { distance3 } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** Snow with a body of its own, thicker than what the surface shader lays: on roofs and wings, and in drifts. */

const identity = new Matrix4();

/** A smooth sheet through a grid of points, `columns + 1` to a row, given row by row, its face `toward` that way. */
export const addSheet = (
    context: ChunkContext,
    material: MaterialKey,
    points: readonly Vec3[],
    columns: number,
    toward: Vec3 = [0, 1, 0],
): void => {
    const rows = points.length / (columns + 1) - 1;
    const [first, along, down] = [points[0], points[columns], points[rows * (columns + 1)]].map(
        (point) => new Vector3(...point),
    );
    const faces =
        down
            .sub(first)
            .cross(along.sub(first))
            .dot(new Vector3(...toward)) >= 0;
    const indices: number[] = [];
    for (let row = 0; row < rows; row++)
        for (let column = 0; column < columns; column++) {
            const a = row * (columns + 1) + column;
            const [b, c, d] = [a + 1, a + columns + 1, a + columns + 2];
            indices.push(...(faces ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
        }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    context.mesh.withoutRefinement(() => context.mesh.geometry(material, geometry, identity, 'planar'));
};

/** The corners of a slope: from `a` to `b` along its top, and from `d` to `c` along its foot. */
export type Slope = { a: Vec3; b: Vec3; c: Vec3; d: Vec3 };

/**
 * Snow lying on a slope, up to `depth` thick and rounded off at its edges, heavier towards the foot, where it hangs
 * over in a lip.
 */
export const addSnowBlanket = (context: ChunkContext, { a, b, c, d }: Slope, depth: number): void => {
    const { random } = context;
    const span = (from: Vec3, to: Vec3) => distance3(from, to);
    const columns = Math.max(6, Math.round(span(a, b) / 0.35));
    const rows = Math.max(5, Math.round(span(a, d) / 0.35));
    const waves = Array.from({ length: 5 }, () => ({
        turn: random.range(0, Math.PI * 2),
        rate: random.range(3, 11),
        phase: random.range(0, 6),
    }));
    const points: Vec3[] = [];
    for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
            const [u, v] = [column / columns, row / rows];
            const inset = Math.min(u, 1 - u, v, 1 - v);
            const edge = Math.min(1, inset * 5);
            const swell = waves.reduce(
                (sum, { turn, rate, phase }) =>
                    sum + Math.sin((u * Math.cos(turn) + v * Math.sin(turn)) * rate + phase),
                0,
            );
            const thick = depth * (0.75 + v * 0.4 + swell * 0.09) * Math.sqrt(1 - (1 - edge) ** 2);
            // Its rim is tucked under the edge of what it lies on, so no gap shows.
            const rim = inset === 0 ? -0.05 : 0;
            const spill = v > 0.86 ? (v - 0.86) * 0.9 : 0;
            const at = (axis: 0 | 1 | 2) =>
                lerp(lerp(a[axis], b[axis], u), lerp(d[axis], c[axis], u), v + (inset === 0 ? 0 : spill));
            points.push([at(0), at(1) + thick + rim, at(2)]);
        }
    addSheet(context, 'winterSnow', points, columns);
};

/** How a drift lies, and, in a frame on ground that is not level there, how high that `lies` at a point of the frame. */
type SnowdriftShape = { width: number; reach: number; height: number; yaw: number; lies?: (point: Vec2) => number };

/**
 * A drift against whatever stands behind it: steep on the side it leans on (−z of its heading), running out long and
 * thin ahead. `yaw` is the way it runs out.
 */
export const addSnowdrift = (
    context: ChunkContext,
    [x, z]: Vec2,
    { width, reach, height, yaw, lies }: SnowdriftShape,
): void => {
    const { random } = context;
    const [columns, rows] = [12, 9];
    const lean = random.range(-0.25, 0.25);
    const wave = random.range(0, 6);
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const groundAt = (point: Vec2) => (context.mesh.isInFrame ? (lies?.(point) ?? 0) : context.groundHeight(point));
    const points: Vec3[] = [];
    for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
            const u = (column / columns) * 2 - 1;
            const v = row / rows;
            const across = Math.max(0, 1 - (u - lean * (1 - v)) ** 2);
            const run =
                v < 0.2 ? Math.sin((v / 0.2) * (Math.PI / 2)) : Math.cos(((v - 0.2) / 0.8) * (Math.PI / 2)) ** 1.7;
            const up = height * across * run * (1 + 0.12 * Math.sin(u * 5 + v * 4 + wave));
            const [sx, sz] = [u * width, v * reach * (0.75 + 0.25 * across) - reach * 0.2];
            const [px, pz] = [x + sx * cos + sz * sin, z - sx * sin + sz * cos];
            points.push([px, groundAt([px, pz]) + up - 0.03 - (up < 0.02 ? 0.05 : 0), pz]);
        }
    addSheet(context, 'winterSnow', points, columns);
};
