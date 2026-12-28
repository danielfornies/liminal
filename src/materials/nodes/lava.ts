import { Fn, float, floor, fract, If, length, mix, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';
import { solidFbm, solidHash, solidNoise } from './solidPattern';

/** How lava moves: `pool` creeps across the ground, `fall` pours down a wall, and `coals` lie still and breathe. */
export type LavaFlow = 'pool' | 'fall' | 'coals';

/**
 * How hot a pool of lava runs under its crust at a point of the ground, from 0 to 1. Patches a few metres wide well up
 * and cool over a quarter of a minute as they creep along. The rock over the pool is lit by the same patches (`spotLava`
 * in `spots.ts`), so its light goes where the lava does.
 */
export const lavaSwell = Fn(
    ([at, time]: [Node<'vec2'>, Node<'float'>]) => {
        const creep = vec3(at.x.mul(0.36).add(time.mul(0.02)), time.mul(0.05), at.y.mul(0.36).add(time.mul(0.012)));
        const wide = solidNoise(creep)
            .mul(0.68)
            .add(solidNoise(creep.mul(2.3).add(9.2)).mul(0.32));
        return smoothstep(0.34, 0.78, wide);
    },
    { at: 'vec2', time: 'float', return: 'float' },
);

/** How hot the skin of lava is at a point, from 0 (set) to 1 (molten), and how high its crust stands there. */
type LavaSkin = Node<'vec2'>;

/**
 * The skin of a pool: plates of crust a metre or so across, jostling as they creep, rucked into ropes where they were
 * pushed, with the fire showing between them. Where the lava wells up from beneath the plates part and melt.
 */
const poolSkin = Fn(
    ([point, time]: [Node<'vec3'>, Node<'float'>]) => {
        const at = point.xz.add(vec2(time.mul(0.04), time.mul(0.024))).toVar();
        const stir = time.mul(0.03);
        const bend = vec2(solidNoise(vec3(at.mul(0.6), stir)), solidNoise(vec3(at.mul(0.6).add(17.3), stir.add(4.1))))
            .sub(0.5)
            .toVar();
        const laid = at.add(bend.mul(1.7)).mul(1.05).toVar();
        const cell = floor(laid).toVar();
        const within = fract(laid).toVar();
        const nearest = float(9).toVar();
        const second = float(9).toVar();
        namedLoop('plate', { start: 0, end: 9 }, (plate) => {
            const beside = vec2(float(plate.mod(3)).sub(1), float(plate.div(3)).sub(1)).toVar();
            const place = solidHash(vec3(cell.add(beside), 3.7)).toVar();
            const other = solidHash(vec3(cell.add(beside), 8.1)).toVar();
            const jostle = vec2(sin(time.mul(0.13).add(place.mul(40))), sin(time.mul(0.11).add(other.mul(40))));
            const range = length(beside.add(vec2(place, other)).add(jostle.mul(0.12)).sub(within)).toVar();
            If(range.lessThan(nearest), () => {
                second.assign(nearest);
                nearest.assign(range);
            }).ElseIf(range.lessThan(second), () => {
                second.assign(range);
            });
        });
        const swell = lavaSwell(point.xz, time).toVar();
        const gap = smoothstep(0, mix(0.06, 0.34, swell), second.sub(nearest)).oneMinus();
        // Ropes: arcs of folded skin, bowed the way the plate was pushed.
        const pushed = laid.x.mul(0.8).add(laid.y.mul(0.45)).add(nearest.mul(nearest).mul(1.4)).add(bend.x.mul(1.6));
        const rope = sin(pushed.mul(15)).mul(0.5).add(0.5).toVar();
        const grit = solidNoise(point.mul(7)).toVar();
        const creased = rope.oneMinus().pow(3).mul(swell).mul(0.3);
        const heat = gap
            .mul(swell.mul(0.5).add(0.5))
            .add(creased)
            .add(smoothstep(0.6, 1, swell).mul(rope.mul(0.16).add(0.12)))
            .sub(grit.mul(0.16).mul(swell.oneMinus()));
        return vec2(heat.clamp(0, 1), rope.mul(0.7).add(grit.mul(0.45)));
    },
    { point: 'vec3', time: 'float', return: 'vec2' },
);

/** How fast lava slides down a wall, in metres a second: as thick as honey. */
const slideSpeed = 0.32;

/** The skin of a fall: a thick sheet hanging in folds, rafts of crust riding down on it and stretching apart as they go. */
const fallSkin = Fn(
    ([point, time]: [Node<'vec3'>, Node<'float'>]) => {
        const riding = vec3(point.x, point.y.add(time.mul(slideSpeed)), point.z).toVar();
        const sag = solidNoise(vec3(point.x.mul(2.1), riding.y.mul(0.5), point.z.mul(2.1))).toVar();
        const raft = solidFbm(riding.mul(vec3(1.7, 0.8, 1.7)).add(sag.mul(0.5)));
        const crust = smoothstep(0.44, 0.54, raft).toVar();
        const fold = sin(riding.y.add(sag.mul(0.9)).mul(11))
            .mul(0.5)
            .add(0.5)
            .toVar();
        const thread = smoothstep(
            0,
            0.07,
            solidFbm(riding.mul(vec3(3.4, 0.7, 3.4)).add(5))
                .sub(0.47)
                .abs(),
        ).oneMinus();
        const heat = crust.mul(0.92).oneMinus().mul(fold.mul(0.4).add(0.6)).add(thread.mul(crust).mul(0.5));
        return vec2(heat.clamp(0, 1), fold);
    },
    { point: 'vec3', time: 'float', return: 'vec2' },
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

/** The glow of `skin`: black crust, through a dull red where it is parting, to `base` where it is molten, and yellow at its hottest. */
const glowOf = (base: Node<'vec3'>, skin: LavaSkin): Node<'vec3'> => {
    const heat = skin.x;
    const crust = base.mul(vec3(0.03, 0.05, 0.12)).mul(skin.y.mul(0.8).add(0.2));
    const parting = base.mul(vec3(0.42, 0.16, 0.1));
    return mix(mix(crust, parting, smoothstep(0.02, 0.4, heat)), base, smoothstep(0.35, 0.85, heat)).add(
        vec3(0.6, 0.42, 0.08).mul(heat.pow(5)),
    );
};

/** The glow of lava at `point` in the world, `base` where it is molten. */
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
    return glowOf(base, (flow === 'fall' ? fallSkin : poolSkin)(point, shared.u_time).toVar());
};
