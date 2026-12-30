import { positionLocal, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** TSL: where a vertex of the sea standing in a room is, sunk as far as that has been let out (`design/draining.ts`). */
export const drainedPosition = ({ u_drained }: SharedUniforms): Node<'vec3'> =>
    positionLocal.sub(vec3(0, u_drained, 0));
