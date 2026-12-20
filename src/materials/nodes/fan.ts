import { abs, fract, smoothstep } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** A ventilation fan's blades, shared by its glowing face and the light it throws, so the two turn as one. */
const fanBlades = 5;
/** Radians a second the blades turn. */
const fanSpeed = 1.7;

/**
 * How open a fan is at `radius` (0 at its hub, 1 at its rim) and `angle`, its blades turning with time:
 * 1 where the light behind it shines through, 0 on the hub, the blades and the guard's rings.
 */
export const fanOpening = (shared: SharedUniforms, radius: Node<'float'>, angle: Node<'float'>): Node<'float'> => {
    const turned = angle
        .sub(shared.u_time.mul(fanSpeed))
        .mul(fanBlades / (2 * Math.PI))
        .add(radius.mul(0.4));
    const gap = smoothstep(0.17, 0.25, abs(fract(turned).sub(0.5)));
    const hub = smoothstep(0.22, 0.28, radius);
    const rim = smoothstep(0.93, 1, radius).oneMinus();
    const guard = smoothstep(0.03, 0.08, abs(fract(radius.mul(3.5)).sub(0.5)))
        .mul(0.5)
        .add(0.5);
    return gap.mul(hub).mul(rim).mul(guard);
};
