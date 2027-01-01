import { float, max } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** `falloff` of `rendering/lightField/bake.ts`: how much of a light's power reaches `distanceSquared` metres² from it, out to `reach`. */
export const fieldFalloff = (distanceSquared: Node<'float'>, reach: Node<'float'>): Node<'float'> => {
    const ratio = distanceSquared.div(reach.mul(reach));
    const fade = max(float(1).sub(ratio.mul(ratio)), 0);
    return fade.mul(fade).div(distanceSquared.add(1));
};
