import type { MaterialKey } from '../../materials/materialCatalog';
import { groundDistance, polarOffset } from '../../shared/geometry';
import { times } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { meshStones, stoneOf } from '../props/dreamer/stone';

/** How many times larger than the statue a carving is cut, so that the light on its edges is as much wider. */
const scale = 6;

/**
 * Something huge and hostile cut out of hard planes: every stone is the block its corners (in metres, in the current
 * frame) enclose, flat on every side and sharp at every edge. `name` must say everything that shapes it.
 */
export const addCarving = (
    mesh: MeshBatcher,
    material: MaterialKey,
    name: string,
    stones: () => readonly (readonly Vec3[])[],
): void =>
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () =>
        mesh.faceted(material, `carving:${name}`, () =>
            meshStones(
                stones().map((corners) =>
                    stoneOf(
                        'head',
                        corners.map((corner) => times(corner, 1 / scale)),
                    ),
                ),
            ),
        ),
    );

/** Both halves of something the same on either side of x = 0, or of z = 0. */
export const mirrored = (half: readonly (readonly Vec3[])[], across: 'x' | 'z' = 'x'): Vec3[][] =>
    [1, -1].flatMap((side) =>
        half.map((stone) => stone.map(([x, y, z]): Vec3 => (across === 'x' ? [side * x, y, z] : [x, y, side * z]))),
    );

/** A splinter: a three-cornered foot round `from`, `thick` across, drawn out to a point at `to`. */
export const splinter = (from: Vec3, to: Vec3, thick: number): Vec3[] => {
    const upright = Math.abs(to[1] - from[1]) > groundDistance(from, to);
    const corner = (angle: number): Vec3 => {
        const [a, b] = polarOffset(angle, thick);
        return upright ? [from[0] + a, from[1], from[2] + b] : [from[0], from[1] + a, from[2] + b];
    };
    return [corner(0.4), corner(2.5), corner(4.6), to];
};
