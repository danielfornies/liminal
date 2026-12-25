import { clamp, min, smoothstep, vec2, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { nodeOf } from './nodeOf';

/**
 * How much sunlight reaches a point of the air, as the sun's shadow map says, dark near the map's edges
 * and past them, where it cannot tell. Read at every step, so the read stays where the GPU allows comparisons.
 */
export const sunlit = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
    const coordinates = shared.u_sunShadowMatrix.mul(vec4(point, 1)).xyz.toVar();
    const edge = min(coordinates.xy, coordinates.xy.oneMinus());
    const inside = smoothstep(0, 0.1, min(edge.x, edge.y));
    // Render targets are read with v running down the image.
    const at = clamp(vec2(coordinates.x, coordinates.y.oneMinus()), 0, 1);
    return inside.mul(nodeOf<'float'>(shared.u_sunShadow.sample(at).compare(coordinates.z), 'The sun shadow'));
};
