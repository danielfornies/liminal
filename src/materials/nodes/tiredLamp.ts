import { distance, mix, smoothstep, step } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** How far from its light a lamp's glass may reach, and how far aside of it the glow it throws down does, in metres. */
export const tiredLampReach = { glass: 0.95, glow: 2.6 } as const;

/** How much of its glow the glass at a world point keeps: less than 1 only on the one lamp gone dim (see `rendering/TiredLamp.ts`). */
export const leftByTiredLamp = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> => {
    const lamp = shared.u_tiredLamp;
    const { glass } = tiredLampReach;
    return mix(lamp.w, 1, smoothstep(glass * 0.9, glass, distance(position, lamp.xyz)));
};

/** How much is left of the glowing air at a world point: less than 1 only under the one lamp gone dim. */
export const leftUnderTiredLamp = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> => {
    const lamp = shared.u_tiredLamp;
    const { glass, glow } = tiredLampReach;
    const aside = smoothstep(glow * 0.9, glow, distance(position.xz, lamp.xz));
    return mix(mix(lamp.w, 1, aside), 1, step(lamp.y.add(glass), position.y));
};
