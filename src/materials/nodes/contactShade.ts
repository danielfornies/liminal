import { abs, dot, Fn, float, If, select, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/**
 * How deep the shadows of the lamps chosen for them lie at `position`, from 0 to 1, one channel a lamp: as
 * `ContactShadows` found them in the last frame, read where the point lay in that frame's view. A point that
 * lay elsewhere along the view then, because something else stood in front of it, has none.
 */
export const contactShadowsAt = (shared: SharedUniforms, position: Node<'vec3'>): Node<'vec3'> =>
    Fn(() => {
        const shadows = vec3(0).toVar();
        If(shared.u_contactStrength.greaterThan(0), () => {
            const clip = shared.u_contactViewProjection.mul(vec4(position, 1)).toVar();
            const screen = clip.xy.div(clip.w).mul(0.5).add(0.5).toVar();
            // Render targets are read with v running down the image.
            const at = vec2(screen.x, screen.y.oneMinus()).toVar();
            If(clip.w.greaterThan(0.05).and(at.clamp().sub(at).length().equal(0)), () => {
                const mask = shared.u_contactMask.sample(at).level(float(0)).toVar();
                If(abs(mask.a.sub(clip.w)).lessThan(clip.w.mul(0.03).add(0.05)), () => {
                    shadows.assign(mask.rgb.mul(shared.u_contactStrength));
                });
            });
        });
        return shadows;
    })();

/** How much of the light of lamp `index` gets past what stands near a point with `shadows` on it. */
export const contactLightThrough = (
    shared: SharedUniforms,
    index: Node<'int'>,
    shadows: Node<'vec3'>,
): Node<'float'> => {
    const channel = shared.u_contactChannels.element(index);
    const shadow = select(channel.lessThan(0.5), shadows.x, select(channel.lessThan(1.5), shadows.y, shadows.z));
    return select(channel.lessThan(0), 1, shadow.oneMinus());
};

/**
 * How much of the light field's fill gets past what stands near a point with `shadows` on it: that fill is
 * mostly the same lamps' light, spread through a room that lets furniture pass (see `ContactShadows`).
 */
export const contactFillThrough = (shared: SharedUniforms, shadows: Node<'vec3'>): Node<'float'> =>
    dot(shadows, shared.u_contactFill).oneMinus();
