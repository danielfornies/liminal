import {
    abs,
    clamp,
    dot,
    Fn,
    If,
    log2,
    max,
    mix,
    normalView,
    normalWorld,
    positionView,
    positionWorld,
    pow,
    select,
    smoothstep,
    vec2,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** Levels of the mirror's smaller copies that a wholly rough floor blurs what is endlessly far off by. */
const blurOfRoughness = 9;

/** Levels added to that, so that what stands a storey up, such as a ceiling and its lamps, is about as soft as `blurOfRoughness` says. */
const blurAloft = 0.7;

/** Levels sharper than the floor's own blur that the copy lies in which tells how near the floor a mirrored thing stands. */
const sharperLook = 1;

/** The least share of the way that is told apart: nearer the floor than this, everything is as sharp as the mirror has it. */
const leastShare = 1 / 512;

/** Less of the mirror than this never shows, however bright the lamp in it. */
const leastMirrored = 0.002;

/**
 * The `alpha` a solid thing is drawn with. In the floor's mirror it says what share of the way from the eye by way of the floor
 * lies past the floor: next to none at the foot of a chair, and all of it for the sky. The way up from the floor and
 * the way down to it slope alike, so the two heights tell. Every other view keeps `alpha`.
 */
export const mirroredAlpha = (shared: SharedUniforms, alpha: Node<'float'>): Node<'float'> => {
    const eyeDepth = shared.u_mirrorEyeDepth;
    const height = max(positionWorld.y.sub(shared.u_reflectionHeight), 0);
    return select(eyeDepth.greaterThan(0), height.div(height.add(eyeDepth)), alpha);
};

/**
 * The floor's mirror (see `PlanarReflection`), stronger at a glancing look and on glossier floors, drawn only on
 * the plane it was rendered for: floors on other levels would show it in the wrong place.
 *
 * A rough floor scatters light over a cone, which is narrow where it begins. So a chair's feet are mirrored sharply where
 * they stand, and its back, the wall and the lamps ever more softly, as {@link mirroredAlpha} tells how far each is.
 */
export const withReflection = (
    shared: SharedUniforms,
    intensity: Node<'float'>,
    surfaceRoughness: Node<'float'>,
    color: Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const mirrored = color.toVar();
        const facing = clamp(dot(normalView, positionView.negate().normalize()), 0, 1);
        const fresnel = pow(facing.oneMinus(), 5).mul(0.96).add(0.04);
        const gloss = pow(clamp(surfaceRoughness.oneMinus(), 0, 1), 1.4);
        const onPlane = smoothstep(0.2, 0.6, abs(positionWorld.y.sub(shared.u_reflectionHeight))).oneMinus();
        const amount = clamp(
            fresnel.mul(gloss).mul(intensity).mul(shared.u_reflectionIntensity).mul(onPlane).mul(1.6),
            0,
            1,
        ).toVar();
        const bump = normalWorld.xz.mul(0.04).toVar();
        If(amount.greaterThan(leastMirrored), () => {
            const projected = shared.u_reflectionMatrix.mul(vec4(positionWorld, 1)).toVar();
            // Render targets are read with v running down the image.
            const at = projected.xy.div(projected.w).toVar();
            const mirrorAt = (place: Node<'vec2'>, level: Node<'float'>) =>
                shared.u_reflectionMap.sample(vec2(place.x, place.y.oneMinus())).level(level);
            const blur = surfaceRoughness.mul(blurOfRoughness).toVar();
            const share = clamp(mirrorAt(at, max(blur.sub(sharperLook), 0)).a, leastShare, 1).toVar();
            const level = max(blur.add(blurAloft).add(log2(share)), 0);
            mirrored.assign(mix(mirrored, mirrorAt(at.add(bump.mul(share)), level).rgb, amount));
        });
        return mirrored;
    })();
