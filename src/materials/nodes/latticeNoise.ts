import { floor, fract, mix, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** Smooth noise at `point`, a cell of its lattice to a metre, between the values `hashAt` gives the lattice's points. */
export const latticeNoise = (point: Node<'vec3'>, hashAt: (at: Node<'vec3'>) => Node<'float'>): Node<'float'> => {
    const cell = floor(point).toVar();
    const within = fract(point).toVar();
    const eased = within.mul(within).mul(within.mul(-2).add(3)).toVar();
    const corner = (x: number, y: number, z: number) => hashAt(cell.add(vec3(x, y, z)));
    const layer = (z: number) =>
        mix(mix(corner(0, 0, z), corner(1, 0, z), eased.x), mix(corner(0, 1, z), corner(1, 1, z), eased.x), eased.y);
    return mix(layer(0), layer(1), eased.z);
};
