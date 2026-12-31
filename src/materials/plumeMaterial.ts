import { AdditiveBlending, Color } from 'three';
import {
    abs,
    cameraPosition,
    dot,
    exp,
    float,
    max,
    mix,
    normalGeometry,
    normalize,
    normalWorld,
    positionGeometry,
    positionView,
    positionWorld,
    sin,
    smoothstep,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { Motion } from '../types/machinery';
import type { PlumeSpec } from './materialSpec';
import { movedPosition } from './movedPosition';
import { atmosphereLayer, fadeIntoHaze, lampsInSea, sampleLightField, smogBefore } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { daylightLeft, throughSea, underSeaOr } from './nodes/sea';
import type { SharedUniforms } from './sharedUniforms';
import type { SkylineLook } from './standInMaterial';
import { dustNoise } from './volumeMaterial';

/**
 * How plumes rise. A plume is one tube, its texture coordinates its width in metres and the height up it from 0 at
 * the mouth to 1 at the top. Its billows are noise that climbs through it, so nothing is simulated and one layer
 * of it is shaded.
 */
const plumeConfig = {
    /** Metres a second smoke climbs, and fire. */
    climb: { smoke: 1.7, fire: 6.5 },
    /** How far the billows push the tube's skin out, as a share of its width. */
    swell: 0.16,
} as const;

/** The tube's skin, pushed in and out by billows climbing it. */
const billowing = (shared: SharedUniforms, climb: number): Node<'vec3'> => {
    const width = uv().x;
    const rise = positionGeometry.y.sub(shared.u_time.mul(climb)).div(max(width, 0.2)).toVar();
    const round = dot(normalGeometry, vec3(2.3, 0, 3.1)).toVar();
    const swell = sin(rise.mul(2.1).add(round)).add(sin(rise.mul(3.7).sub(round.mul(1.7))).mul(0.6));
    return positionGeometry.add(
        normalGeometry.mul(
            swell
                .mul(width)
                .mul(plumeConfig.swell)
                .mul(smoothstep(0, 0.12, uv().y)),
        ),
    );
};

/** Billows climbing past the point being shaded, from 0 to 1, in features about half the plume's width across at its
 * mouth, or `breadth` times as broad. */
const billowsAt = (shared: SharedUniforms, climb: number, breadth = 1): Node<'float'> => {
    const size = max(uv().x, 0.25).toVar();
    const at = positionWorld.sub(vec3(0, shared.u_time.mul(climb), 0)).toVar();
    // The sizes at which the noise is read must not vary along the tube, or it would stretch as it climbed.
    const [coarse, fine] = [dustNoise(at.mul(0.85 / breadth)), dustNoise(at.mul(2.3 / breadth))];
    return mix(fine, coarse, smoothstep(0.3, 1.6, size))
        .mul(0.6)
        .add(fine.mul(0.4));
};

/** How squarely the tube faces the eye, from 0 at its outline to 1 at its middle. */
const facingEye = (): Node<'float'> => abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))));

const plumeMaterial = (shared: SharedUniforms, motion: Motion, climb: number): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    material.positionNode = motion === 'still' ? billowing(shared, climb) : movedPosition(shared, motion);
    return material;
};

type SmokeSpec = Extract<PlumeSpec, { substance: 'smoke' }>;

/** The billows of smoke past the point being shaded, and how much of what is behind they hide. */
const smokeOf = (
    spec: SmokeSpec,
    shared: SharedUniforms,
    breadth = 1,
): { billows: Node<'float'>; alpha: Node<'float'> } => {
    const up = uv().y;
    const billows = billowsAt(shared, plumeConfig.climb.smoke, breadth).toVar();
    const thick = facingEye().mul(1.25).add(billows.mul(0.9)).sub(up.mul(0.5)).sub(0.45);
    const ends = smoothstep(0, 0.02, up).mul(smoothstep(1, 0.7, up));
    const alpha = smoothstep(0, 0.75, thick).mul(ends).mul(spec.opacity).mul(leftByDark(shared, positionWorld.xz));
    return { billows, alpha };
};

/** The colour of smoke in the `light` of the sky, and in that of `lamps`. */
const smokeColour = (
    spec: SmokeSpec,
    billows: Node<'float'>,
    light: Node<'vec3'>,
    lamps: Node<'vec3'>,
): Node<'vec3'> => {
    const top = normalWorld.y.mul(0.35).add(0.65);
    return uniform(new Color(spec.color)).rgb.mul(light.mul(top).add(lamps).mul(billows.mul(0.9).add(0.35)));
};

/**
 * Smoke high over the roofs, out of the light of any lamp: lit by the sky the eye is under, and seen as
 * whatever it pours from is. Its billows are `breadth` times as broad as those of smoke near by, or they would show as specks.
 */
export const createHighSmokeMaterial = (
    spec: SmokeSpec,
    shared: SharedUniforms,
    { throughAir, remains, corners }: SkylineLook,
    breadth: number,
): MeshBasicNodeMaterial => {
    const material = plumeMaterial(shared, 'still', plumeConfig.climb.smoke);
    if (corners) material.vertexNode = corners;
    const { billows, alpha } = smokeOf(spec, shared, breadth);
    const light = atmosphereLayer(shared, cameraPosition.xz, 0).rgb;
    material.colorNode = vec4(
        throughAir(smokeColour(spec, billows, light, vec3(0)), positionWorld),
        alpha.mul(remains(positionWorld)),
    );
    return material;
};

/**
 * Smoke, thick at the mouth and torn to rags at the top, lit by the sky of its place and the lamps it passes. `bySea` it
 * may pour out under the water, lit by what light the water has, and is seen through it.
 */
export const createSmokeMaterial = (
    spec: Extract<PlumeSpec, { substance: 'smoke' }>,
    shared: SharedUniforms,
    motion: Motion,
    bySea: boolean,
): MeshBasicNodeMaterial => {
    const material = plumeMaterial(shared, motion, plumeConfig.climb.smoke);
    const { billows, alpha } = smokeOf(spec, shared);
    const sky = atmosphereLayer(shared, positionWorld.xz, 0);
    const haze = atmosphereLayer(shared, positionWorld.xz, 3).toVar();
    const lamps = sampleLightField(shared, positionWorld).rgb;
    const litBy = (light: Node<'vec3'>): Node<'vec3'> => smokeColour(spec, billows, light, lamps.mul(0.35));
    const dry = () => {
        const optical = haze.a.mul(positionView.z.negate());
        return mix(haze.rgb, smogBefore(shared, litBy(sky.rgb), positionWorld), exp(optical.mul(optical).negate()));
    };
    const drowned = () => {
        const day = shared.u_seaLight.mul(daylightLeft(shared, shared.u_sea.x.sub(positionWorld.y)));
        return throughSea(shared, litBy(day), positionWorld, lampsInSea(shared));
    };
    material.colorNode = vec4(bySea ? underSeaOr(shared, drowned, dry) : dry(), alpha);
    return material;
};

/**
 * Fire roaring up out of a mouth: white at its heart, its tongues redder and thinner the higher they lick. It
 * stands as tall as its light is strong, so a flare that bursts leaps up as it lights the yard. On the `skyline` it burns
 * through the haze, until the clouds take it.
 */
export const createFireMaterial = (
    spec: Extract<PlumeSpec, { substance: 'fire' }>,
    shared: SharedUniforms,
    motion: Motion,
    skyline?: SkylineLook & { breadth: number },
): { material: MeshBasicNodeMaterial; apply: (level: number, color: number) => void } => {
    const climb = plumeConfig.climb.fire;
    const material = plumeMaterial(shared, motion, climb);
    if (skyline?.corners) material.vertexNode = skyline.corners;
    const level = uniform(0.85);
    const color = uniform(new Color(spec.color));
    const up = uv().y.div(max(level, 0.05)).toVar();
    const heat = facingEye()
        .mul(1.1)
        .add(billowsAt(shared, climb, skyline?.breadth).mul(1.1))
        .sub(up.mul(1.25))
        .sub(0.35)
        .clamp(0, 1)
        .toVar();
    const flame = mix(color.rgb.mul(vec3(0.75, 0.32, 0.18)), color.rgb, smoothstep(0.1, 0.55, heat));
    const glow = mix(flame, vec3(1, 0.86, 0.58), smoothstep(0.6, 1, heat));
    material.blending = AdditiveBlending;
    material.colorNode = vec4(
        glow
            .mul(smoothstep(0.02, 0.4, heat))
            .mul(float(spec.luminance))
            .mul(skyline ? skyline.remains(positionWorld) : fadeIntoHaze(shared, positionView.z.negate()))
            .mul(leftByDark(shared, positionWorld.xz)),
        1,
    );
    const apply = (strength: number, shown: number) => {
        level.value = strength;
        color.value.setHex(shown);
    };
    return { material, apply };
};
