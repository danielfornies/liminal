import { Color, DoubleSide } from 'three';
import {
    abs,
    cameraPosition,
    cameraViewMatrix,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    frontFacing,
    If,
    length,
    max,
    min,
    mix,
    mx_worley_noise_float,
    normalize,
    positionWorld,
    pow,
    screenUV,
    select,
    sin,
    smoothstep,
    sqrt,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { coverAt } from '../rendering/weather/CoverMap';
import type { WaterSpec } from './materialSpec';
import { luminance, rainAt, sampleLightField } from './nodes/air';
import { drainedPosition } from './nodes/drained';
import { viewUnderWater } from './nodes/viewUnderWater';
import { simulatedWaterAt, waderChurn } from './nodes/waterDisturbance';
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

/**
 * How much of the water at `at` lies under foam, from its `amount` in the simulation: clusters of bubbles that
 * thin to a lace at the edges and drift a little as they burst.
 */
const foam = (shared: SharedUniforms, at: Node<'vec2'>, amount: Node<'float'>): Node<'float'> =>
    Fn(() => {
        const covered = float(0).toVar();
        If(amount.greaterThan(0.02), () => {
            const drift = shared.u_time.mul(0.25);
            const coarse = mx_worley_noise_float(vec3(at.mul(9), drift));
            const fine = mx_worley_noise_float(vec3(at.mul(26), drift.mul(1.7)));
            const bubbles = coarse.mul(0.6).add(fine.mul(0.4)).toVar();
            const reach = clamp(amount, 0, 1.2).mul(0.8);
            covered.assign(
                smoothstep(reach.sub(0.15), reach.add(0.05), bubbles)
                    .oneMinus()
                    .mul(min(amount.mul(3), 0.92)),
            );
        });
        return covered;
    })();

/** How light passing a body of water fares: its colour, how clear it is, and the sky it shows. */
type WaterLook = { waterColor: Node<'color'>; clarity: Node<'float'>; sky: Node<'color'>; mirrorsRoom: boolean };

/**
 * The surface at `at`: its normal, with the simulated water and the wader's churn on the swell, and how much of
 * the simulation reaches it. Only the water the simulation holds takes it, not a fountain on a terrace over the
 * pool, say.
 */
const surfaceAt = (shared: SharedUniforms, at: Node<'vec2'>) => {
    const water = simulatedWaterAt(shared, at);
    const simulated = smoothstep(0.15, 0.3, abs(positionWorld.y.sub(water.level)))
        .oneMinus()
        .mul(water.reach)
        .toVar();
    const surface = water.surface.mul(simulated).toVar();
    const churn = waderChurn(shared, at).toVar();
    // Rain falling on open water rings it as it does the puddles.
    const sheltered = positionWorld.y.lessThan(coverAt(shared, at).sub(0.15));
    const rain = select(sheltered, 0, rainAt(shared, at).div(3).mul(shared.u_weather.z)).toVar();
    const rings = select(rain.greaterThan(0.02), rainRings(at, rain, shared.u_time).mul(0.05), vec2(0));
    const normal = waterNormal(shared, at, surface.xy.add(churn.xy).add(rings)).toVar();
    return { normal, surface, churn, simulated, depth: water.depth };
};

/** The room's mirror in the water, bent by its `normal`, or the sky where the mirror does not reach. */
const mirrorIn = (shared: SharedUniforms, normal: Node<'vec3'>, sky: Node<'color'>): Node<'vec3'> => {
    const projected = shared.u_reflectionMatrix.mul(vec4(positionWorld, 1)).toVar();
    const mirrorAt = projected.xy.div(projected.w).add(normal.xz.mul(0.07)).toVar();
    const onPlane = smoothstep(0.3, 0.8, abs(positionWorld.y.sub(shared.u_reflectionHeight))).oneMinus();
    // Render targets are read with v running down the image.
    const mirrored = shared.u_reflectionMap.sample(vec2(mirrorAt.x, mirrorAt.y.oneMinus())).rgb;
    return mix(sky, mirrored, shared.u_reflectionIntensity.mul(onPlane));
};

/**
 * What shows through the water from above: whatever lies below, bent where the surface slopes as light leaving
 * it is, and dimmed along the refracted ray's path down to it, red first, so the shallows show their floor plainly
 * and the deep end goes dark and blue-green, the more so at a glancing look. Over it, the light the water itself
 * scatters: dark in an unlit hall, glowing where lamps shine. Water the simulation does not hold keeps a depth of
 * its own clarity.
 */
const seenThrough = (
    shared: SharedUniforms,
    look: WaterLook,
    { normal, simulated, depth }: { normal: Node<'vec3'>; simulated: Node<'float'>; depth: Node<'float'> },
    toCamera: Node<'vec3'>,
): Node<'vec3'> => {
    const { waterColor, clarity } = look;
    const distance = length(cameraPosition.sub(positionWorld));
    const thickness = select(simulated.greaterThan(0.5), min(depth, 2), float(0.8));
    const bend = cameraViewMatrix.mul(vec4(normal.x, 0, normal.z, 0)).xy.mul(thickness.mul(0.25).div(distance));
    // Screen coordinates run down the view; the camera's own frame runs up it.
    const behind = viewUnderWater.sample(screenUV.add(vec2(bend.x, bend.y.negate()))).rgb;
    const along = clamp(dot(normal, toCamera), 0.05, 1);
    const refracted = sqrt(
        along
            .mul(along)
            .oneMinus()
            .div(1.33 * 1.33)
            .oneMinus(),
    );
    const extinction = vec3(1.45, 1, 0.8).mul(mix(2.2, 0.18, clarity));
    const transmitted = mix(
        vec3(max(mix(0.3, 0.82, clarity), 0)),
        exp(extinction.mul(depth.div(refracted)).negate()),
        simulated,
    ).toVar();
    const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.3, 0))).toVar();
    const scattered = clamp(field.a.mul(0.8).add(dot(field.rgb, luminance)).mul(0.7), 0.05, 1.6);
    const body = waterColor.mul(scattered).mul(dot(transmitted, luminance).oneMinus());
    return behind.mul(transmitted).add(body);
};

/** Whether water mirrors the room round it. */
export const isMirror = ({ sky, mirrorsRoom }: WaterSpec): boolean => !sky || !!mirrorsRoom;

/**
 * Pool water: layered wave normals with the simulated water on them, the floor seen through it bent and dimmed,
 * the shared planar reflection over that, foam, and Snell's window from below.
 */
export const createWaterMaterial = (spec: WaterSpec, shared: SharedUniforms): HazedMaterial => {
    const look: WaterLook = {
        waterColor: uniform(new Color(spec.color)),
        clarity: uniform(spec.clarity ?? 0.75),
        sky: uniform(spec.sky ? new Color(spec.sky) : fallbackSky),
        mirrorsRoom: isMirror(spec),
    };
    const { waterColor, sky, mirrorsRoom } = look;
    const at = positionWorld.xz;
    const surface = surfaceAt(shared, at);
    const { normal } = surface;
    const toCamera = normalize(cameraPosition.sub(positionWorld)).toVar();

    // Seen from below: Snell's window lets the light in overhead; beyond it the surface mirrors the deep.
    const window = smoothstep(0.6, 0.7, abs(dot(normal, toCamera)));
    const through = sky.mul(shared.u_daylight.mul(0.9).add(0.5));
    const below = vec4(mix(waterColor.mul(0.3), through, window), mix(0.95, 0.75, window));

    const fresnel = pow(clamp(dot(normal, toCamera), 0, 1).oneMinus(), 5)
        .mul(0.98)
        .add(0.02)
        .toVar();
    const overhead = mirrorsRoom ? mirrorIn(shared, normal, sky) : sky.mul(clamp(shared.u_daylight, 0.06, 1));
    const seen = mix(seenThrough(shared, look, surface, toCamera), overhead, fresnel);
    // Crests of stirred water gather the light overhead into glints.
    const glint = sky.mul(max(surface.churn.z, 0).mul(0.1).add(max(surface.surface.z, 0).mul(6)));
    // Foam lies on the water, white in whatever light reaches it.
    const froth = foam(shared, at, surface.surface.w).toVar();
    const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.3, 0)));
    const foamLight = vec3(clamp(field.a.add(dot(field.rgb, luminance)), 0.05, 1.6).mul(0.8)).add(
        sky.mul(shared.u_daylight.mul(0.2)),
    );
    const above = vec4(mix(seen.add(glint), foamLight, froth), 1);

    const material = new HazedMaterial(shared, {
        name: 'water',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        // Level water never lies over itself, so both its sides are drawn at once.
        forceSinglePass: true,
    });
    material.colorNode = select(frontFacing, above, below);
    if (spec.drains) material.positionNode = drainedPosition(shared);
    return material;
};
