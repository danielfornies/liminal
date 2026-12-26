import { abs, clamp, float, floor, fract, length, max, min, mix, select, sign, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import { hash13 } from '../materials/volumeMaterial';

/**
 * What the structures drawn in place of a sky are built of (`structureBeyond.ts`, `cityBeyond.ts`): boxes met by a ray
 * that walks a grid of cells, and the patterns laid on their faces.
 */

/** The length of the vector `x`, `y`. */
export const distanceOf = (x: Node<'float'>, y: Node<'float'>) => length(vec2(x, y));

/** Smooth noise from 0 to 1 over `point`, a lump to a unit, a pattern of its own for each `salt`. */
export const lumps = (point: Node<'vec2'>, salt: number | Node<'float'>) => {
    const cell = floor(point).toVar();
    const within = fract(point).toVar();
    const eased = within.mul(within).mul(within.mul(-2).add(3)).toVar();
    const corner = (x: number, y: number) => hash13(vec3(cell.x.add(x), cell.y.add(y), salt));
    return mix(mix(corner(0, 0), corner(1, 0), eased.x), mix(corner(0, 1), corner(1, 1), eased.x), eased.y);
};

/** Where a ray first meets a box: x the distance, from the ray's origin; yzw the face's normal. A miss is far off. */
export const boxHit = (origin: Node<'vec3'>, inverse: Node<'vec3'>, low: Node<'vec3'>, high: Node<'vec3'>) => {
    const a = low.sub(origin).mul(inverse);
    const b = high.sub(origin).mul(inverse);
    const near = min(a, b).toVar();
    const far = max(a, b);
    const entry = max(max(near.x, near.y), near.z).toVar();
    const exit = min(min(far.x, far.y), far.z);
    const axis = vec3(
        select(near.x.greaterThanEqual(entry), 1, 0),
        select(near.y.greaterThanEqual(entry), 1, 0),
        select(near.z.greaterThanEqual(entry), 1, 0),
    );
    const normal = axis.mul(sign(inverse)).negate();
    return vec4(select(entry.lessThanEqual(exit).and(exit.greaterThanEqual(0)), entry, float(1e9)), normal);
};

/** The nearer of two hits, as {@link boxHit} gives them. */
export const nearer = (a: Node<'vec4'>, b: Node<'vec4'>) => select(a.x.lessThan(b.x), a, b);

/**
 * How much of a pixel `footprint` metres across, centred at `coordinate`, falls between `from` and `to`: a
 * band seen sharp near by and averaged into a faint glimmer far off.
 */
export const band = (coordinate: Node<'float'>, from: number, to: number, footprint: Node<'float'>) => {
    const width = max(footprint, 0.02);
    const half = width.mul(0.5);
    return clamp(
        min(coordinate.add(half), to)
            .sub(max(coordinate.sub(half), from))
            .div(width),
        0,
        1,
    );
};

/**
 * Walks a ray from `origin` along `ray` through a grid of cells `size` big, at most `cells` of them, one at a time. `visit`
 * is given each cell, its lowest corner and how far along the ray it is left, and stops the walk with `Break()`.
 */
export const walkCells = (
    { origin, ray, size, cells }: { origin: Node<'vec3'>; ray: Node<'vec3'>; size: Node<'vec3'>; cells: number },
    visit: (cell: Node<'vec3'>, corner: Node<'vec3'>, inverse: Node<'vec3'>, leaves: Node<'float'>) => void,
): void => {
    const inverse = vec3(1).div(ray).toVar();
    const stride = sign(ray).toVar();
    const cell = floor(origin.div(size)).toVar();
    const crossing = cell.add(max(stride, 0)).mul(size).sub(origin).mul(inverse).toVar();
    const delta = abs(size.mul(inverse)).toVar();
    namedLoop('bay', { start: 0, end: cells }, () => {
        visit(cell, cell.mul(size).toVar(), inverse, min(min(crossing.x, crossing.y), crossing.z));
        const alongX = crossing.x.lessThanEqual(crossing.y).and(crossing.x.lessThanEqual(crossing.z));
        const alongY = alongX.not().and(crossing.y.lessThanEqual(crossing.z));
        const choice = vec3(select(alongX, 1, 0), select(alongY, 1, 0), select(alongX.or(alongY), 0, 1));
        cell.addAssign(choice.mul(stride));
        crossing.addAssign(choice.mul(delta));
    });
};
