import { Color, DoubleSide } from 'three';
import {
    abs,
    cameraPosition,
    clamp,
    cos,
    dot,
    frontFacing,
    max,
    mix,
    normalize,
    positionWorld,
    pow,
    select,
    sin,
    smoothstep,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { coverAt } from '../rendering/weather/CoverMap';
import type { WaterSpec } from './materialSpec';
import { rainAt, sampleLightField } from './nodes/air';
import { waterDisturbance } from './nodes/waterDisturbance';
import { rainRings } from './nodes/wetness';
import type { SharedUniforms } from './sharedUniforms';
import { HazedMaterial } from './surfaceMaterial';

/** The sky a pool shows where the room's mirror does not reach, and through its surface from below. */
const fallbackSky = new Color(0.8, 0.9, 0.92);

/**
 * The slope of amplitude * sin(dot(direction, position) * frequency + time * speed). Water waves of wavenumber
 * k move at sqrt(g k); a sheltered indoor pool's are slowed to half that, so fine ripples still run ahead of
 * the swell the way they do on real water instead of all drifting together.
 */
const waveSlope = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    [x, z]: [number, number],
    frequency: number,
    amplitude: number,
): Node<'vec2'> => {
    const length = Math.hypot(x, z);
    const direction = vec2(x / length, z / length);
    const speed = 0.5 * Math.sqrt(9.81 * frequency);
    return direction.mul(
        cos(dot(position, direction).mul(frequency).add(shared.u_time.mul(speed))).mul(frequency * amplitude),
    );
};

/** The surface normal: the pool's own swell plus `disturbance`, the slope of what has stirred it. */
const waterNormal = (shared: SharedUniforms, position: Node<'vec2'>, disturbance: Node<'vec2'>): Node<'vec3'> => {
    const { u_time } = shared;
    // A slow warp bends the crests so the swell never lines up in straight rows.
    const warped = position
        .add(
            vec2(sin(position.y.mul(0.63).add(u_time.mul(0.21))), cos(position.x.mul(0.71).sub(u_time.mul(0.17)))).mul(
                0.22,
            ),
        )
        .toVar();
    const slope = waveSlope(shared, warped, [1, 0.3], 1.7, 0.014)
        .add(waveSlope(shared, warped, [-0.4, 1], 2.6, 0.011))
        .add(waveSlope(shared, position, [0.7, -0.8], 4.3, 0.007))
        .add(waveSlope(shared, warped, [-0.9, -0.2], 7.9, 0.0035))
        .add(waveSlope(shared, position, [0.2, 0.9], 13, 0.0018))
        .add(waveSlope(shared, warped, [-0.6, -0.7], 21, 0.0009))
        .add(disturbance)
        .toVar();
    return normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
};

/** Pool water: layered wave normals, ripples where it is disturbed, the shared planar reflection, Snell's window. */
export const createWaterMaterial = (spec: WaterSpec, shared: SharedUniforms): HazedMaterial => {
    const waterColor = uniform(new Color(spec.color));
    const clarity = uniform(spec.clarity ?? 0.75);
    const sky = uniform(fallbackSky);
    const { u_daylight, u_weather, u_reflectionHeight, u_reflectionIntensity } = shared;

    const at = positionWorld.xz;
    const disturbance = waterDisturbance(shared, at).toVar();
    // Rain falling on open water rings it as it does the puddles.
    const sheltered = positionWorld.y.lessThan(coverAt(shared, at).sub(0.15));
    const rain = select(sheltered, 0, rainAt(shared, at).div(3).mul(u_weather.z)).toVar();
    const rings = select(rain.greaterThan(0.02), rainRings(at, rain, shared.u_time).mul(0.05), vec2(0));
    const normal = waterNormal(shared, at, disturbance.xy.add(rings)).toVar();
    const toCamera = normalize(cameraPosition.sub(positionWorld)).toVar();

    // Seen from below: Snell's window lets the light in overhead; beyond it the surface mirrors the deep.
    const window = smoothstep(0.6, 0.7, abs(dot(normal, toCamera)));
    const through = sky.mul(u_daylight.mul(0.9).add(0.5));
    const below = vec4(mix(waterColor.mul(0.3), through, window), mix(0.95, 0.75, window));

    const fresnel = pow(clamp(dot(normal, toCamera), 0, 1).oneMinus(), 5)
        .mul(0.98)
        .add(0.02)
        .toVar();
    const projected = shared.u_reflectionMatrix.mul(vec4(positionWorld, 1)).toVar();
    const mirrorAt = projected.xy.div(projected.w).add(normal.xz.mul(0.07)).toVar();
    const onPlane = smoothstep(0.3, 0.8, abs(positionWorld.y.sub(u_reflectionHeight))).oneMinus();
    // Render targets are read with v running down the image.
    const mirrored = shared.u_reflectionMap.sample(vec2(mirrorAt.x, mirrorAt.y.oneMinus())).rgb;
    const reflection = mix(sky, mirrored, u_reflectionIntensity.mul(onPlane));
    // Blending gives background * (1 - alpha) + color * alpha; solve for a body tint plus a reflection.
    const transmittance = mix(0.3, 0.82, clarity).toVar();
    const alpha = fresnel.oneMinus().mul(transmittance).oneMinus().toVar();
    // The water's own colour is light scattered inside it: dark in an unlit hall, glowing where lamps shine.
    const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.3, 0))).toVar();
    const scattered = clamp(field.a.mul(0.8).add(dot(field.rgb, vec3(0.2126, 0.7152, 0.0722)).mul(0.7)), 0.05, 1.6);
    // Crests of stirred water gather the light overhead into glints.
    const glint = sky.mul(max(disturbance.z, 0).mul(0.1));
    const body = waterColor.mul(scattered).mul(transmittance.oneMinus()).mul(fresnel.oneMinus());
    const above = vec4(body.add(reflection.mul(fresnel)).add(glint).div(max(alpha, 1e-3)), alpha);

    const material = new HazedMaterial(shared, {
        name: 'water',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
    });
    material.colorNode = select(frontFacing, above, below);
    return material;
};
