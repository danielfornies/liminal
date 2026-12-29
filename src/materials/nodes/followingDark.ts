import { abs, dot, Fn, float, If, length, mix, smoothstep, step, vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { lurkingConfig } from '../../design/lurkingWolf';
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

/**
 * How much of the light at a world point the dark of a wolf's tunnel leaves (`Lair`): none a metre in from either
 * end of it, though it lies under the open sky. It takes the light of the haze in there too, so that nothing shows but eyes.
 */
export const leftInLair = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> =>
    Fn(() => {
        const left = float(1).toVar();
        const { xy: across, z: top, w: isNear } = shared.u_lairReach;
        If(isNear.greaterThan(0), () => {
            const { xy: middle, zw: outward } = shared.u_lairDark;
            const from = position.xz.sub(middle).toVar();
            const out = dot(from, outward).toVar();
            const deep = across.y.sub(abs(out));
            const under = step(position.y, top.sub(out.mul(shared.u_lairRise)));
            const within = under.mul(step(abs(dot(from, vec2(outward.y.negate(), outward.x))), across.x));
            left.assign(within.mul(smoothstep(0, lurkingConfig.dark.fades, deep)).oneMinus());
        });
        return left;
    })();

/** How much of the haze is left at a world point round the mouth of a wolf's tunnel: it stands off from there, so that the hole is seen. */
export const clearedByLair = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> =>
    Fn(() => {
        const left = float(1).toVar();
        const { y: along, w: isNear } = shared.u_lairReach;
        If(isNear.greaterThan(0), () => {
            const { xy: middle, zw: outward } = shared.u_lairDark;
            const { left: least, within, by } = lurkingConfig.haze;
            left.assign(mix(least, 1, smoothstep(within, by, length(position.xz.sub(middle).sub(outward.mul(along))))));
        });
        return left;
    })();
