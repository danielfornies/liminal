import { Fn, float, mix, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { solidFbm } from './solidPattern';

/** How lava moves: `pool` creeps across the ground, `fall` pours down a wall, and `coals` lie still and breathe. */
export type LavaFlow = 'pool' | 'fall' | 'coals';

/**
 * How molten lava is at a point, from 0 (cooled to a dark crust) to 1 (white hot). Veins of fire wander
 * through the crust, and wide patches of heat swell and fade as the surface drifts or pours.
 */
const lavaHeat = Fn(
    ([point, time, falling]: [Node<'vec3'>, Node<'float'>, Node<'float'>]) => {
        const stretched = point.mul(vec3(1, falling.mul(-0.65).add(1), 1)).toVar();
        const drift = vec3(time.mul(0.06), falling.mul(time).mul(1.1), time.mul(0.035)).toVar();
        const veins = solidFbm(stretched.mul(0.7).add(drift));
        const crack = smoothstep(0, 0.16, veins.sub(0.5).abs()).oneMinus();
        const swell = smoothstep(0.36, 0.66, solidFbm(stretched.mul(0.21).add(drift.mul(0.4))));
        return crack.mul(0.85).add(swell.mul(0.55)).add(crack.mul(swell).mul(0.4)).min(1);
    },
    { point: 'vec3', time: 'float', falling: 'float', return: 'float' },
);

/** How hot a bed of coals is at a point, from 0 to 1: lumps gone to ash, their gaps glowing as draughts cross them. */
const coalHeat = Fn(
    ([point, time]: [Node<'vec3'>, Node<'float'>]) => {
        const lumps = solidFbm(point.mul(15));
        const gaps = smoothstep(0.01, 0.09, lumps.sub(0.47).abs()).oneMinus();
        const draught = solidFbm(point.mul(3.2).add(vec3(time.mul(0.22), time.mul(-0.3), time.mul(0.16))));
        return gaps
            .mul(0.6)
            .add(0.04)
            .mul(smoothstep(0.3, 0.62, draught).mul(0.8).add(0.2))
            .min(1);
    },
    { point: 'vec3', time: 'float', return: 'float' },
);

/** The glow of lava at `point` in the world: `base` where it is molten, a dull red crust where it is not. */
export const lavaColor = (
    shared: SharedUniforms,
    base: Node<'vec3'>,
    point: Node<'vec3'>,
    flow: LavaFlow,
): Node<'vec3'> => {
    if (flow === 'coals') {
        const heat = coalHeat(point, shared.u_time);
        return base.mul(mix(vec3(0.02, 0.012, 0.01), vec3(1, 1.3, 1), heat.pow(1.5)));
    }
    const heat = lavaHeat(point, shared.u_time, float(flow === 'fall' ? 1 : 0));
    const crust = base.mul(vec3(0.24, 0.05, 0.014));
    const hottest = vec3(1.5, 0.8, 0.2).mul(heat.pow(4));
    return mix(crust, base, heat.pow(0.8)).add(hottest);
};
