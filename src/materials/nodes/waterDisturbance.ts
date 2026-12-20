import { clamp, cos, dot, exp, Fn, float, If, length, max, min, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** The pools' water simulated at a point (see `WaterSurface`), and how far the simulation holds there. */
type SimulatedWater = {
    /** The slope of the surface along `x` and `z`, its height above the level in metres, and its foam. */
    surface: Node<'vec4'>;
    /** The water's depth there in metres, and the height of its surface. */
    depth: Node<'float'>;
    level: Node<'float'>;
    /** 1 inside the simulated window over water, fading to 0 at its sides and off the water. */
    reach: Node<'float'>;
};

/** Reads the simulated water under the point `xz` of the floor plane, at level 0, as its data has no mipmaps. */
export const simulatedWaterAt = (shared: SharedUniforms, xz: Node<'vec2'>): SimulatedWater => {
    const window = shared.u_waterWindow;
    const uv = xz.sub(window.xy).mul(window.z).toVar();
    const edge = min(min(uv.x, uv.y), min(uv.x.oneMinus(), uv.y.oneMinus())).div(window.z.mul(window.w)).toVar();
    const mask = shared.u_waterMask.sample(uv).level(float(0)).toVar();
    const inside = smoothstep(4, 14, edge).mul(mask.z).toVar();
    return {
        surface: shared.u_waterSurface.sample(uv).level(float(0)).mul(inside),
        depth: mask.x.div(max(mask.z, 1e-3)),
        level: mask.y.div(max(mask.z, 1e-3)),
        reach: inside,
    };
};

/**
 * How the simulated water lifts the point `position` floating on it, in metres: nothing on water at another level,
 * such as a fountain on a terrace over a pool.
 */
export const waterHeightAt = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> => {
    const water = simulatedWaterAt(shared, position.xz);
    const near = smoothstep(0.15, 0.3, position.y.sub(water.level).abs()).oneMinus();
    return water.surface.z.mul(near);
};

/**
 * How the simulated water above `position`, on the floor under a pool, focuses the light passing down through it:
 * positive under a lens of water, negative where it spreads the light thin. A crest over a point, where the surface
 * curves down all round, is a lens: the focus is minus the surface's curvature, read across two texels.
 */
export const waterFocusAt = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> =>
    Fn(() => {
        const water = simulatedWaterAt(shared, position.xz);
        const under = smoothstep(-0.05, 0.1, water.level.sub(position.y)).mul(water.reach).toVar();
        const focus = float(0).toVar();
        If(under.greaterThan(0.001), () => {
            const window = shared.u_waterWindow;
            const uv = position.xz.sub(window.xy).mul(window.z).toVar();
            // Two texels, in the window's own units.
            const step = window.w.mul(window.z).mul(2).toVar();
            const heightAt = (x: number, z: number) =>
                shared.u_waterSurface.sample(uv.add(vec2(step.mul(x), step.mul(z)))).level(float(0)).z;
            const meters = window.w.mul(2);
            const curvature = heightAt(1, 0)
                .add(heightAt(-1, 0))
                .add(heightAt(0, 1))
                .add(heightAt(0, -1))
                .sub(water.surface.z.mul(4))
                .div(meters.mul(meters));
            focus.assign(curvature.mul(-0.08).mul(under));
        });
        return focus;
    })();

/** Choppy crossing wavelets, as strong as `churn`. */
const waderChop = (shared: SharedUniforms, position: Node<'vec2'>, churn: Node<'float'>): Node<'vec3'> => {
    const p = position.mul(11).toVar();
    const t = shared.u_time;
    const chop = vec2(
        sin(
            p.x
                .mul(1.3)
                .add(t.mul(6.1))
                .add(sin(p.y.mul(0.9).sub(t.mul(4.3))).mul(2)),
        ).add(
            sin(
                p.y
                    .mul(2.3)
                    .sub(t.mul(7.7))
                    .add(sin(p.x.mul(1.7).add(t.mul(3.1))).mul(1.5)),
            ),
        ),
        cos(
            p.y
                .mul(1.1)
                .sub(t.mul(5.3))
                .add(sin(p.x.mul(1.4).add(t.mul(3.7))).mul(2)),
        ).add(
            cos(
                p.x
                    .mul(2.1)
                    .add(t.mul(6.9))
                    .add(sin(p.y.mul(1.9).sub(t.mul(2.9))).mul(1.5)),
            ),
        ),
    ).toVar();
    return vec3(chop.mul(0.035), chop.x.mul(chop.y).mul(0.35)).mul(churn);
};

/**
 * Water churned by a body wading through it, finer than the simulation holds: choppy crossing wavelets round the
 * legs, rougher in the lee behind them as they push on. The simulation (`WaterSurface`) makes the bow wave, the
 * hollow behind and the wake. Gives the slope as `xy` and, as `z`, how the churn focuses the light below.
 */
export const waderChurn = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec3'> =>
    Fn(() => {
        const agitation = shared.u_wader.z;
        const offset = position.sub(shared.u_wader.xy).toVar();
        const distanceToBody = length(offset).toVar();
        const flow = shared.u_waderFlow.xy;
        const speed = length(flow).toVar();
        const heading = flow.div(max(speed, 1e-3)).toVar();
        const behind = dot(offset, heading).negate().toVar();
        const across = dot(offset, vec2(heading.y.negate(), heading.x));
        const moving = clamp(speed.div(0.85), 0, 1.4).mul(shared.u_waderFlow.z);
        const near = smoothstep(0.2, 0.9, distanceToBody).oneMinus();
        const lee = exp(across.mul(across).mul(-14))
            .mul(smoothstep(0, 0.35, behind))
            .mul(exp(behind.div(-1.3)));
        const churn = near.mul(agitation).add(lee.mul(moving).mul(0.7)).toVar();
        const churned = vec3(0).toVar();
        If(agitation.greaterThan(0).and(distanceToBody.lessThan(3.6)).and(churn.greaterThan(0.002)), () => {
            churned.assign(waderChop(shared, position, churn));
        });
        return churned;
    })();
