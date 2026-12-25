import { dot, Fn, floor, fract, mix, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** Three numbers from 0 to 1 out of a cell of space, the same every time. */
export const cellHash = Fn(
    ([cell]: [Node<'vec3'>]) => {
        const p = fract(cell.mul(vec3(0.1031, 0.103, 0.0973))).toVar();
        p.addAssign(dot(p, p.yxz.add(33.33)));
        return fract(p.xxy.add(p.yzz).mul(p.zyx));
    },
    { cell: 'vec3', return: 'vec3' },
);

/** Smooth noise from 0 to 1 through space, a metre to a cell, so it breaks up the same way down every side of a thing. */
export const spaceNoise = Fn(
    ([point]: [Node<'vec3'>]) => {
        const cell = floor(point).toVar();
        const f = fract(point).toVar();
        const eased = f.mul(f).mul(f.mul(-2).add(3)).toVar();
        const corner = (x: number, y: number, z: number) => cellHash(cell.add(vec3(x, y, z))).x;
        const low = mix(
            mix(corner(0, 0, 0), corner(1, 0, 0), eased.x),
            mix(corner(0, 0, 1), corner(1, 0, 1), eased.x),
            eased.z,
        );
        const high = mix(
            mix(corner(0, 1, 0), corner(1, 1, 0), eased.x),
            mix(corner(0, 1, 1), corner(1, 1, 1), eased.x),
            eased.z,
        );
        return mix(low, high, eased.y);
    },
    { point: 'vec3', return: 'float' },
);
