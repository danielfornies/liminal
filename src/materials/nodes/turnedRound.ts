import { cos, cross, dot, Fn, sin } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** `offset` turned by `angle` round the unit `axis` (Rodrigues' rotation). */
export const turnedRound = Fn(
    ([offset, axis, angle]: [Node<'vec3'>, Node<'vec3'>, Node<'float'>]) => {
        const cosine = cos(angle).toVar();
        return offset
            .mul(cosine)
            .add(cross(axis, offset).mul(sin(angle)))
            .add(axis.mul(dot(axis, offset)).mul(cosine.oneMinus()));
    },
    { offset: 'vec3', axis: 'vec3', angle: 'float', return: 'vec3' },
);
