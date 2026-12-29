import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import { extrudeOutline } from '../elements/facadeSite';
import type { MeshBatcher } from '../MeshBatcher';

/** The pierced blocks along the top of a garden wall, each pattern of them drawn in the plane of the wall, x along it. */

/** A bar of a block from `a` to `b`, `thick` in the plane of the wall. */
const drawBar = (mesh: MeshBatcher, paint: MaterialKey, a: Vec2, b: Vec2, thick: number): void => {
    // Rounded to the centimetre, so that equal bars share one mesh.
    const length = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 100) / 100 + 0.01;
    mesh.orientedBox(
        paint,
        [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0],
        [length, thick, 0.1],
        [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])],
    );
};

/** Calls `draw` for the middle of every block of a panel, blocks as near `size` as fill it whole. */
const eachBlock = (
    [x0, x1]: Vec2,
    [y0, y1]: Vec2,
    size: Vec2,
    draw: (x: number, y: number, half: Vec2) => void,
): void => {
    const [columns, rows] = [
        Math.max(1, Math.round((x1 - x0) / size[0])),
        Math.max(1, Math.round((y1 - y0) / size[1])),
    ];
    const half: Vec2 = [(x1 - x0) / columns / 2, (y1 - y0) / rows / 2];
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) draw(x0 + (column * 2 + 1) * half[0], y0 + (row * 2 + 1) * half[1], half);
};

/** Blocks with an eye in each, stacked in columns, so that a wall of them looks at whoever goes by. */
export const drawEyeBlocks = (mesh: MeshBatcher, paint: MaterialKey, span: Vec2, heights: Vec2): void =>
    eachBlock(span, heights, [0.42, 0.22], (x, y, [halfX, halfY]) => {
        mesh.box(paint, [x - halfX, y - halfY, -0.05], [x - halfX + 0.03, y + halfY, 0.05], ['top', 'bottom']);
        for (const side of [-1, 1])
            for (const [from, to] of [
                [-1, -0.38],
                [-0.38, 0.38],
                [0.38, 1],
            ]) {
                const lidAt = (t: number): Vec2 => [x + t * halfX, y + side * halfY * (0.25 + 0.75 * (1 - t * t))];
                drawBar(mesh, paint, lidAt(from), lidAt(to), 0.032);
            }
    });

/** Blocks with a ring in the middle of each, and an arm from it to every corner. */
export const drawRingBlocks = (mesh: MeshBatcher, paint: MaterialKey, span: Vec2, heights: Vec2): void =>
    eachBlock(span, heights, [0.46, 0.34], (x, y, [halfX, halfY]) => {
        const ring = Math.min(halfX, halfY) * 0.58;
        const sides = 8;
        const at = (side: number): Vec2 => {
            const angle = ((side + 0.5) / sides) * Math.PI * 2;
            return [x + Math.cos(angle) * ring, y + Math.sin(angle) * ring];
        };
        for (let side = 0; side < sides; side++) drawBar(mesh, paint, at(side), at(side + 1), 0.036);
        for (const sx of [-1, 1])
            for (const sy of [-1, 1])
                drawBar(
                    mesh,
                    paint,
                    [x + sx * ring * 0.72, y + sy * ring * 0.72],
                    [x + sx * halfX, y + sy * halfY],
                    0.036,
                );
    });

/** One petal of a flower, `long` out from its heart and leaning at `angle`. */
const petalAt = ([x, y]: Vec2, long: number, angle: number): Vec2[] => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [
        [0.06, 0],
        [0.38, -0.17],
        [0.72, -0.17],
        [1, 0],
        [0.72, 0.17],
        [0.38, 0.17],
    ].map(([out, across]): Vec2 => [x + (out * c - across * s) * long, y + (out * s + across * c) * long]);
};

/** Blocks with a flower of four petals in each. */
export const drawPetalBlocks = (mesh: MeshBatcher, paint: MaterialKey, span: Vec2, heights: Vec2): void =>
    eachBlock(span, heights, [0.32, 0.32], (x, y, [halfX, halfY]) => {
        mesh.box(paint, [x - halfX, y - halfY, -0.045], [x - halfX + 0.022, y + halfY, 0.045], ['top', 'bottom']);
        mesh.box(paint, [x - halfX, y - halfY, -0.045], [x + halfX, y - halfY + 0.022, 0.045], ['e', 'w']);
        const slope = Math.atan2(halfY, halfX);
        for (const angle of [slope, Math.PI - slope, Math.PI + slope, -slope])
            extrudeOutline(mesh, paint, petalAt([x, y], Math.hypot(halfX, halfY), angle), [-0.04, 0.04]);
    });
