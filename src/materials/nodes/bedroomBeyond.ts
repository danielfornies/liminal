import {
    cameraPosition,
    dFdx,
    dFdy,
    float,
    If,
    length,
    log2,
    max,
    mix,
    normalize,
    normalWorldGeometry,
    positionWorld,
    smoothstep,
    texture,
    uv,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { bedroomView } from '../../design/bedroomView';
import type { SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';

/**
 * How the doorway onto the bedroom looks: steps along each look into the room, and halvings of the last to find
 * where it lands; the distances between which the light in the doorway clears to show the room, in metres; and how
 * much brighter than it is the room shows, to read as daylight from indoors.
 */
const beyondConfig = { steps: 14, halvings: 5, clearsBetween: [5, 11], glow: 1.7 } as const;

const { standOff, eye, spread, farthest, brightest, texels } = bedroomView;

/**
 * The real bedroom through a doorway whose surface faces the eye and whose texture coordinates are metres right of
 * its middle and up from its sill. Each look is followed through the photograph's depth to what it lands on, so
 * the room shifts behind the doorway as a real one would. From far off there is only `light`.
 */
export const bedroomBeyond = (shared: SharedUniforms, light: Node<'vec3'>): Node<'vec3'> => {
    const toSurface = positionWorld.sub(cameraPosition).toVar();
    const look = normalize(toSurface).toVar();
    const right = vec3(normalWorldGeometry.z, 0, normalWorldGeometry.x.negate());
    const inward = max(look.dot(normalWorldGeometry).negate(), 0.02);
    // What a look moves across and up for each metre into the room.
    const slope = vec2(look.dot(right), look.y).div(inward).toVar();
    const entry = uv().toVar();
    const pictureAt = (depth: Node<'float'>) => {
        const place = entry.add(slope.mul(depth)).sub(vec2(0, eye));
        const across = place.div(depth.add(standOff).mul(2 * spread));
        return vec2(across.x.add(0.5), float(0.5).sub(across.y)).clamp(vec2(0.001), vec2(0.999));
    };
    const depthAt = (depth: Node<'float'>) =>
        texture(shared.u_bedroomDepth, pictureAt(depth)).level(float(0)).r.mul(farthest);

    const before = float(0).toVar();
    const after = float(farthest).toVar();
    const landed = float(0).toVar();
    namedLoop('bedroomStep', { start: 1, end: beyondConfig.steps, inclusive: true }, (index) => {
        If(landed.equal(0), () => {
            // Closer together near the doorway, where a step shows most.
            const share = float(index).div(beyondConfig.steps);
            const depth = share
                .mul(share.add(1))
                .mul(farthest / 2)
                .toVar();
            If(depth.greaterThanEqual(depthAt(depth)), () => {
                after.assign(depth);
                landed.assign(1);
            }).Else(() => {
                before.assign(depth);
            });
        });
    });
    namedLoop('bedroomHalving', { start: 0, end: beyondConfig.halvings }, () => {
        const middle = before.add(after).mul(0.5).toVar();
        If(middle.greaterThanEqual(depthAt(middle)), () => {
            after.assign(middle);
        }).Else(() => {
            before.assign(middle);
        });
    });
    // As blurred as the picture's texels are smaller than the screen's, there where the look lands.
    const away = length(toSurface);
    const perPixel = max(length(dFdx(look)), length(dFdy(look)));
    const texelMeters = after.add(standOff).mul((2 * spread) / texels);
    const blur = log2(perPixel.mul(away.add(after)).div(texelMeters).max(1));
    const room = texture(shared.u_bedroomColor, pictureAt(after))
        .level(blur)
        .rgb.mul(brightest * beyondConfig.glow);
    const [clear, veiled] = beyondConfig.clearsBetween;
    return mix(room, light, max(smoothstep(clear, veiled, away), shared.u_bedroomSeen.oneMinus()));
};
