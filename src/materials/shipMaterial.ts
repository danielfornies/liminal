import { DoubleSide } from 'three';
import {
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    clamp,
    dot,
    Fn,
    length,
    max,
    mix,
    modelViewMatrix,
    normalize,
    normalWorld,
    positionLocal,
    positionWorld,
    smoothstep,
    step,
    uniform,
    vec2,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { horizonAir, skyAir } from '../rendering/skyAir';
import { seaVeil } from './oceanMaterial';
import type { SharedUniforms } from './sharedUniforms';

/** What the ship shows of itself: the share of its lights that burn, but for the last one, which always does. */
export const createShipState = () => ({ lights: uniform(1) });
export type ShipState = ReturnType<typeof createShipState>;

/**
 * Where a thing on the sea past the far plane lies in depth, as shares of the way to it: behind all that stands on the
 * land, and before the sea and the great wave. `spans` is how many metres of itself are told apart in it.
 */
const farOff = { from: 0.99966, over: 0.00022, spans: 70 } as const;

/** How the sea gives the ship back: how much of it, how far down in metres it is lost, and how wide the swell breaks it up. */
const mirrored = { share: 0.42, lost: 20, breaks: 1.6 } as const;

/**
 * A ship far out on the sea, as the day and the haze over the water leave it, its lamps lit. The hull is cut off at the
 * water, where it is wet and the swell washes up it. With `isMirrored` it is what the sea shows of it instead, upside down
 * and broken by the swell.
 */
export const createShipMaterial = (
    shared: SharedUniforms,
    { lights }: ShipState,
    isMirrored: boolean,
): MeshBasicNodeMaterial => {
    const { u_time, u_sea, u_greatWave, u_seaPattern, u_seaLight, u_sunDirection } = shared;
    const material = new MeshBasicNodeMaterial({
        name: isMirrored ? 'shipMirrored' : 'ship',
        transparent: true,
        depthWrite: !isMirrored,
        side: isMirrored ? DoubleSide : undefined,
        fog: false,
    });
    const painted = attribute<'vec4'>('paint', 'vec4');
    const burns = step(attribute<'float'>('lasts', 'float'), lights.add(0.001));
    // The glass of a light gone out is dark.
    const paint = vec4(painted.rgb.mul(burns.mul(0.96).add(0.04)), painted.a.mul(burns)).toVarying('v_shipPaint');
    material.vertexNode = Fn(() => {
        const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
        const middle = modelViewMatrix.mul(vec4(0, 0, 0, 1)).z.negate();
        const behind = clamp(clip.w.sub(middle).div(farOff.spans).add(0.5), 0, 1);
        return vec4(clip.xy, clip.w.mul(behind.mul(farOff.over).add(farOff.from)), clip.w);
    })();
    material.outputNode = Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const distance = length(ray).toVar();
        const over = positionWorld.y
            .sub(u_sea.x)
            .mul(isMirrored ? -1 : 1)
            .toVar();
        const wash = u_seaPattern
            .sample(vec2(positionWorld.x.add(positionWorld.z).div(19), u_time.mul(0.05)))
            .y.sub(0.35)
            .toVar();
        over.lessThan(isMirrored ? 0 : wash.mul(0.5)).discard();
        const haze = horizonAir(shared, normalize(ray.xz)).toVar();
        const zenith = skyAir(shared, cameraPosition.xz, 1).rgb.toVar();
        const sun = skyAir(shared, cameraPosition.xz, 2).toVar();
        const open = clamp(sun.a, 0, 1).oneMinus();
        const up = normalWorld.y.mul(0.5).add(0.5);
        const lit = mix(haze.rgb.mul(0.45), zenith.mul(0.75).add(haze.rgb.mul(0.35)), up)
            .add(
                sun.rgb
                    .mul(max(dot(normalWorld, u_sunDirection), 0))
                    .mul(open)
                    .mul(0.8),
            )
            .toVar();
        const wet = smoothstep(2.2, 0.4, over).toVar();
        const froth = smoothstep(0.9, 0.2, over.sub(wash.mul(1.1))).mul(isMirrored ? 0 : 0.7);
        const own = paint.rgb.mul(wet.mul(-0.45).add(1)).mul(lit).toVar();
        own.assign(mix(own, lit.mul(0.6), froth));
        own.addAssign(paint.rgb.mul(paint.a));
        const veil = seaVeil(distance, haze.a).toVar();
        const shown = u_greatWave.z;
        if (!isMirrored) return vec4(mix(own, haze.rgb, veil), shown);

        const broken = u_seaPattern.sample(
            vec2(
                positionWorld.x.sub(positionWorld.z).div(23).add(u_time.mul(0.02)),
                over.div(mirrored.breaks).add(u_time.mul(0.11)),
            ),
        ).y;
        const shows = smoothstep(0.25, 0.7, broken.sub(over.div(mirrored.lost).mul(0.5)))
            .mul(smoothstep(mirrored.lost, 0, over))
            .mul(mirrored.share)
            .mul(veil.oneMinus());
        return vec4(mix(own, u_seaLight.mul(0.3), 0.35), shows.mul(shown));
    })();
    return material;
};
