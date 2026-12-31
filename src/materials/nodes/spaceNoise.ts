import { dot, Fn, fract, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { latticeNoise } from './latticeNoise';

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
export const spaceNoise = Fn(([point]: [Node<'vec3'>]) => latticeNoise(point, (at) => cellHash(at).x), {
    point: 'vec3',
    return: 'float',
});
