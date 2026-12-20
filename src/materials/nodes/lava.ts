import { Fn, float, mix, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { solidFbm } from './solidPattern';

/** How lava moves: `pool` creeps across the ground, `fall` pours down a wall. */
export type LavaFlow = 'pool' | 'fall';

/**
 * How molten lava is at a point, from 0 (cooled to a dark crust) to 1 (white hot). Veins of fire wander
 * through the crust, and wide patches of heat swell and fade as the surface drifts or pours.
 */
const lavaHeat = Fn(
    ([point, time, falling]: [Node<'vec3'>, Node<'float'>, Node<'float'>]) => {
        const stretched = point.mul(vec3(1, falling.mul(-0.65).add(1), 1)).toVar();
        const drift = vec3(time.mul(0.06), falling.mul(time).mul(1.1), time.mul(0.035)).toVar();
        const veins = solidFbm(stretched.mul(0.7).add(drift));
        const crack = smoothstep(0, 0.1, veins.sub(0.5).abs()).oneMinus();
        const swell = smoothstep(0.42, 0.72, solidFbm(stretched.mul(0.21).add(drift.mul(0.4))));
        return crack.mul(0.85).add(swell.mul(0.55)).add(crack.mul(swell).mul(0.4)).min(1);
    },
    { point: 'vec3', time: 'float', falling: 'float', return: 'float' },
);

/** The glow of lava at `point` in the world: `base` where it is molten, a dull red crust where it is not. */
export const lavaColor = (
    shared: SharedUniforms,
    base: Node<'vec3'>,
    point: Node<'vec3'>,
    flow: LavaFlow,
): Node<'vec3'> => {
    const heat = lavaHeat(point, shared.u_time, float(flow === 'fall' ? 1 : 0));
    const crust = base.mul(vec3(0.16, 0.035, 0.012));
    const hottest = vec3(1.5, 0.8, 0.2).mul(heat.pow(4));
    return mix(crust, base, heat.pow(0.8)).add(hottest);
};
