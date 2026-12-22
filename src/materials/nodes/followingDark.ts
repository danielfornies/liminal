import { dot, mix, smoothstep } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { uneaseConfig } from '../../design/unease';
import type { SharedUniforms } from '../sharedUniforms';

const { softness, left } = uneaseConfig.dark;

/**
 * How much of the light at a world point `[x, z]` the dark that follows leaves, 1 before its front (see
 * `design/followingDark.ts`). Whatever is drawn takes it last, over its own light and the haze's, so lamps, their
 * glow, daylight and reflections all go together.
 */
export const leftByDark = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> => {
    const front = shared.u_followingDark;
    const past = smoothstep(-softness, softness, dot(position, front.xy).sub(front.z));
    return mix(1, mix(left, 1, past), front.w);
};
