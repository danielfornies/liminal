import { abs, dot, Fn, float, If, int, max, select, sqrt, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { lightFieldConfig } from '../../rendering/lightField/bake';
import type { SharedUniforms } from '../sharedUniforms';
import { facingShare } from './air';
import { fieldFalloff } from './fieldFalloff';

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

/** The least of the light field's fill that is left in any shadow: what has bounced there, and what a field of metre cells blurs. */
const leastFill = 0.12;

/**
 * The light of the field, `light`, left on a surface at `position` facing `normal` with `shadows` on it. The field spreads each
 * lamp's light through the room past any furniture (see `ContactShadows`). So whatever hides a lamp from the surface takes away
 * what that lamp gave the field there, and leaves what others gave and what bounced.
 */
export const fillThrough = (
    shared: SharedUniforms,
    light: Node<'vec3'>,
    shadows: Node<'vec3'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const taken = vec3(0).toVar();
        const { u_contactOwners: owners, u_lamps: lamps } = shared;
        for (const [shadow, owner] of [
            [shadows.x, owners.x],
            [shadows.y, owners.y],
            [shadows.z, owners.z],
        ])
            If(shadow.greaterThan(0.004).and(owner.greaterThanEqual(0)), () => {
                const place = int(owner).mul(2).toVar();
                const power = lamps.element(place.add(1)).toVar();
                const toLamp = lamps.element(place).xyz.sub(position).toVar();
                const distanceSquared = dot(toLamp, toLamp).toVar();
                // As much more as the field gives a side turned to where its light comes from (`lightFieldOn`).
                const facing = dot(toLamp, normal)
                    .div(sqrt(distanceSquared.add(1e-6)))
                    .mul(facingShare)
                    .add(1);
                const given = fieldFalloff(distanceSquared, power.w).mul(facing).mul(lightFieldConfig.gain);
                taken.addAssign(power.rgb.mul(given).mul(shared.u_lightFieldStrength).mul(shadow));
            });
        return max(light.sub(taken), light.mul(leastFill));
    })();
