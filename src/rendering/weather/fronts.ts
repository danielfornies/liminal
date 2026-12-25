import { atan, clamp, dot, exp, float, If, length, max, mix, normalize, pow, smoothstep, vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { skyNoise } from '../skyNoise';

/**
 * The wall of dust or snow a storm comes on behind, standing across the horizon upwind: how high it reaches as it arrives,
 * in radians, how far round to either side it stretches at first and at last, as the cosine of the way off its middle, and
 * how fast it boils over.
 */
const frontConfig = { highest: 0.62, stretches: [0.45, -0.75], boils: 0.035 } as const;

/** TSL: lumps heaped on lumps, from 0 to 1, at a point of the front's face. */
const heaped = (at: Node<'vec2'>): Node<'float'> =>
    skyNoise(at)
        .mul(0.5)
        .add(skyNoise(at.mul(2.3).add(17.3)).mul(0.29))
        .add(skyNoise(at.mul(5.1).add(5.9)).mul(0.21));

/**
 * TSL: the `sky` along `direction` with the front of the next weather (`u_front`) before it: a wall that climbs the sky as
 * it comes, its top heaped up and boiling, its foot in its own shade. `haze` is the air it is seen against. With no front
 * it costs one comparison.
 */
export const frontOver = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    haze: Node<'vec3'>,
    sky: Node<'vec3'>,
): Node<'vec3'> => {
    const { u_front, u_frontTint, u_time, u_openSun } = shared;
    const seen = sky.toVar();
    If(u_front.w.greaterThan(0.002), () => {
        const comes = u_front.z.toVar();
        const flat = normalize(direction.xz.add(1e-5)).toVar();
        const facing = dot(flat, u_front.xy).toVar();
        const aside = atan(flat.x.mul(u_front.y).sub(flat.y.mul(u_front.x)), facing).toVar();
        const up = atan(direction.y, length(direction.xz)).toVar();
        // It stands low and far for a long while, then rises quickly over the last of its way.
        const reach = comes.mul(comes).mul(frontConfig.highest).add(0.035).toVar();
        const [narrow, wide] = frontConfig.stretches;
        const spread = smoothstep(mix(narrow, wide, comes), mix(narrow, wide, comes).add(0.6), facing);
        const crest = skyNoise(vec2(aside.mul(2.1).add(3.7), u_time.mul(0.012)));
        const top = reach.mul(crest.mul(0.75).add(0.55)).mul(spread).toVar();
        If(up.lessThan(top.mul(1.35).add(0.01)).and(top.greaterThan(0.004)), () => {
            // Its lumps grow as it nears, and roll up its face and over.
            const size = mix(15, 4.2, pow(comes, 0.6));
            const at = vec2(aside, up.mul(1.25)).mul(size).toVar();
            at.y.subAssign(u_time.mul(frontConfig.boils).mul(3));
            at.x.addAssign(u_time.mul(frontConfig.boils));
            const lumps = heaped(at).toVar();
            const high = clamp(up.div(max(top, 1e-3)), 0, 1.4).toVar();
            const solid = smoothstep(0, 0.16, float(1).sub(high).add(lumps.sub(0.5).mul(0.62)));
            // Each lump is lit from above and from the side, and shades the one under it.
            const relief = lumps.sub(heaped(at.add(vec2(0.16, 0.3)))).mul(2.6);
            const shade = clamp(relief.add(high.mul(0.6)).add(0.26), 0.1, 1.1);
            // The thicker the colour it brings, the deeper it stands: sand brown, snow still white.
            const body = haze.mul(u_frontTint).mul(u_frontTint).add(u_openSun.mul(haze).mul(0.06));
            const face = body.mul(shade);
            // Far off it pales into the air before it.
            const paled = mix(haze, face, mix(0.55, 0.95, comes));
            const foot = exp(max(up, 0).mul(-26)).mul(0.35);
            seen.assign(mix(sky, mix(paled, haze, foot), solid.mul(u_front.w)));
        });
    });
    return seen;
};
