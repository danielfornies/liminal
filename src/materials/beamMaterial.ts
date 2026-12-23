import { AdditiveBlending, Color, DoubleSide, Vector2, Vector3 } from 'three';
import {
    abs,
    cameraPosition,
    clamp,
    distance,
    dot,
    exp,
    Fn,
    float,
    fract,
    length,
    max,
    min,
    mix,
    modelViewProjection,
    positionWorld,
    screenCoordinate,
    select,
    sign,
    smoothstep,
    step,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { SunBeam } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { VolumeSpec } from './materialSpec';
import { fadeIntoHaze } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { namedLoop } from './nodes/namedLoop';
import { nodeOf } from './nodes/nodeOf';
import type { SharedUniforms } from './sharedUniforms';
import { dustNoise, hash13 } from './volumeMaterial';

/** Past this distance from the eye a shadowed beam is outside the sun's shadow map, where it shows nothing. */
const shadowedReach = 32;

/**
 * The box a beam fills once sheared upright: each metre below the top slides it by `shear`, along the sun's slant.
 * Walls stop it at `withinMin` and `withinMax` on the ground.
 */
type BeamBox = {
    boxMin: Node<'vec3'>;
    boxMax: Node<'vec3'>;
    shear: Node<'vec2'>;
    withinMin: Node<'vec2'>;
    withinMax: Node<'vec2'>;
};

/** The share of a beam's breadth over which it fades at each side: a beam through leaves has no edge at all. */
const softness = { window: 0.32, leaves: 0.5 } as const;

/** Soft across the beam: full in the middle, fading to nothing at its sides over `share` of its breadth. */
const across = (value: Node<'float'>, low: Node<'float'>, high: Node<'float'>, share: number): Node<'float'> => {
    const soft = high.sub(low).mul(share);
    return smoothstep(low, low.add(soft), value).mul(smoothstep(high, high.sub(soft), value));
};

/** How thick the beam is at a point of its box: soft across it, fading in and out along it. */
const thickness = (
    { boxMin, boxMax }: BeamBox,
    point: Node<'vec3'>,
    shadowed: boolean,
    share: number,
): Node<'float'> => {
    const height = point.y.sub(boxMin.y).div(boxMax.y.sub(boxMin.y));
    // Falling from the open sky, a shadowed beam fades in below the top, where the air around it is as bright,
    // and runs down to the ground at full strength.
    const along = shadowed
        ? smoothstep(0, 0.03, height).mul(smoothstep(1, share === softness.leaves ? 0.45 : 0.8, height))
        : smoothstep(0, 0.22, height)
              .mul(smoothstep(1, 0.9, height))
              .mul(mix(0.55, 1, height));
    return across(point.x, boxMin.x, boxMax.x, share)
        .mul(across(point.z, boxMin.z, boxMax.z, share))
        .mul(along);
};

/** Dust drifting through the beam, around 1. */
export const dust = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> =>
    dustNoise(point.mul(1.7).add(vec3(0, shared.u_time.mul(0.08), shared.u_time.mul(0.05))))
        .mul(0.4)
        .add(0.6);

/**
 * How much sunlight reaches a point of a shadowed beam, as the sun's shadow map says, dark near the map's edges
 * and past them, where it cannot tell. Read at every step, so the read stays where the GPU allows comparisons.
 */
const sunlit = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
    const coordinates = shared.u_sunShadowMatrix.mul(vec4(point, 1)).xyz.toVar();
    const edge = min(coordinates.xy, coordinates.xy.oneMinus());
    const inside = smoothstep(0, 0.1, min(edge.x, edge.y));
    // Render targets are read with v running down the image.
    const at = clamp(vec2(coordinates.x, coordinates.y.oneMinus()), 0, 1);
    return inside.mul(nodeOf<'float'>(shared.u_sunShadow.sample(at).compare(coordinates.z), 'The sun shadow'));
};

/**
 * The view ray through a beam's box, sheared upright. Along the ray t = 0 at the eye and t = 1 at this fragment;
 * it crosses the box from `from` to `leave`. Seen from outside, the face where the ray enters draws the whole beam
 * and the far face nothing, so `drawn` says whether this fragment draws it. Nor does a ray that meets the beam
 * outside the walls round it: the slant carries the box on into the room next door, but not the light.
 */
const rayThroughBox = ({ boxMin, boxMax, shear, withinMin, withinMax }: BeamBox) => {
    const ray = positionWorld.sub(cameraPosition).toVar();
    const descent = boxMax.y.sub(cameraPosition.y);
    const start = vec3(
        cameraPosition.x.sub(shear.x.mul(descent)),
        cameraPosition.y,
        cameraPosition.z.sub(shear.y.mul(descent)),
    ).toVar();
    const direction = vec3(ray.x.add(shear.x.mul(ray.y)), ray.y, ray.z.add(shear.y.mul(ray.y))).toVar();
    const awayFromZero = (value: Node<'vec3'>) =>
        sign(value)
            .mul(max(abs(value), vec3(1e-5)))
            .add(step(abs(value), vec3(0)).mul(1e-5));
    const safe = awayFromZero(direction);
    const first = boxMin.sub(start).div(safe).toVar();
    const second = boxMax.sub(start).div(safe).toVar();
    const nearest = min(first, second).toVar();
    const farthest = max(first, second).toVar();
    const enter = max(max(nearest.x, nearest.y), nearest.z).toVar();
    const leaveBox = min(min(farthest.x, farthest.y), farthest.z).toVar();
    const entering = abs(enter.sub(1)).lessThan(abs(leaveBox.sub(1)));
    const from = max(enter, 0).toVar();
    const overGround = awayFromZero(ray).xz;
    const firstWall = withinMin.sub(cameraPosition.xz).div(overGround).toVar();
    const secondWall = withinMax.sub(cameraPosition.xz).div(overGround).toVar();
    const nearWalls = min(firstWall, secondWall);
    const farWalls = max(firstWall, secondWall);
    const inside = max(nearWalls.x, nearWalls.y).lessThanEqual(from.add(1e-4));
    const leave = min(leaveBox, min(farWalls.x, farWalls.y)).toVar();
    return {
        ray,
        start,
        direction,
        from,
        leave,
        drawn: entering.or(enter.lessThanEqual(0)).and(inside).and(leave.greaterThan(from)),
        rayLength: length(ray).toVar(),
    };
};

/**
 * Where a shadowed beam's box is drawn: beyond the reach of the sun's shadow map, measured across the ground from
 * the eye to the beam's axis, the whole box is put past the far plane, so none of it is shaded. So is a beam that
 * is `out` no further than nothing at all.
 */
const withinShadowReach = ({ boxMin, boxMax, shear }: BeamBox, out?: Node<'float'>): Node => {
    const top = boxMin.xz.add(boxMax.xz).mul(0.5);
    const along = shear.mul(boxMax.y.sub(boxMin.y));
    const t = clamp(dot(cameraPosition.xz.sub(top), along).div(max(dot(along, along), 1e-4)), 0, 1);
    const fromAxis = distance(cameraPosition.xz, top.add(along.mul(t)));
    const tooFar = fromAxis.greaterThan(shadowedReach);
    return select(out ? tooFar.or(out.lessThan(0.01)) : tooFar, vec4(0, 0, 2, 1), modelViewProjection);
};

/**
 * A slanting beam of light through dusty air, drawn as the box it fills: each pixel adds up the glow along its
 * view ray through the box, so the beam has no faces or edges, only soft sides. A shadowed beam glows only where
 * the sun's shadow map says the sun reaches. `origin` is the world corner of the beam's chunk.
 */
export const createBeamMaterial = (
    spec: VolumeSpec,
    shared: SharedUniforms,
    beam: SunBeam,
    origin: Vec2,
): MeshBasicNodeMaterial => {
    const { shadowed } = beam;
    const box: BeamBox = {
        boxMin: uniform(new Vector3(beam.rect.x0 + origin[0], beam.bottom, beam.rect.z0 + origin[1])),
        boxMax: uniform(new Vector3(beam.rect.x1 + origin[0], beam.top, beam.rect.z1 + origin[1])),
        shear: uniform(new Vector2(...beam.shear)),
        withinMin: uniform(new Vector2(beam.within.x0 + origin[0], beam.within.z0 + origin[1])),
        withinMax: uniform(new Vector2(beam.within.x1 + origin[0], beam.within.z1 + origin[1])),
    };
    const glow = uniform(new Color(spec.color).multiplyScalar(spec.intensity));
    const out = spec.fleeting ? shared.u_sunBreak : undefined;
    const daylightFactor = uniform(spec.daylight ? 1 : 0);
    // The sun's shadows cut a shadowed beam sharply, so it needs finer steps to keep its edges from grain.
    const steps = shadowed ? 12 : 10;
    const share = spec.fleeting ? softness.leaves : softness.window;

    const color = Fn(() => {
        const { ray, start, direction, from, leave, drawn, rayLength } = rayThroughBox(box);
        const stepSize = leave.sub(from).div(steps).toVar();
        const pixel = screenCoordinate.xy;
        // Interleaved gradient noise for a shadowed beam: neighbouring pixels step at evenly spread offsets, a
        // fine weave rather than grain.
        const jitter = shadowed
            ? fract(fract(dot(pixel, vec2(0.06711056, 0.00583715))).mul(52.9829189))
            : hash13(vec3(pixel.x, pixel.y, pixel.y).add(shared.u_time));
        const total = float(0).toVar();
        namedLoop('beamStep', { start: 0, end: steps }, (i) => {
            const t = from.add(float(i).add(jitter).mul(stepSize)).toVar();
            const point = cameraPosition.add(ray.mul(t)).toVar();
            const nearFade = smoothstep(0.3, 1.8, t.mul(rayLength));
            const shape = thickness(box, start.add(direction.mul(t)), shadowed, share).mul(nearFade);
            total.addAssign(shadowed ? shape.mul(sunlit(shared, point)) : shape.mul(dust(shared, point)));
        });
        // A shadowed beam's dust is read once, halfway through it: the sun's shadows already break the light up.
        if (shadowed) total.mulAssign(dust(shared, cameraPosition.add(ray.mul(from.add(leave).mul(0.5)))));
        // Light scattered towards the eye builds up along the path but saturates, so a wide beam is no wall.
        const depth = total.div(steps).mul(leave.sub(from)).mul(rayLength);
        const amount = exp(depth.mul(-0.35)).oneMinus().mul(1.8);
        const daylight = mix(1, shared.u_daylight, daylightFactor);
        const halfway = from.add(leave).mul(0.5).toVar();
        const hazed = fadeIntoHaze(shared, halfway.mul(rayLength));
        const lit = leftByDark(shared, cameraPosition.add(ray.mul(halfway)).xz);
        const shining = out ? daylight.mul(out) : daylight;
        return select(drawn, glow.mul(amount).mul(shining).mul(hazed).mul(lit), vec3(0));
    })();

    const material = new MeshBasicNodeMaterial({
        name: 'beam',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
    });
    material.colorNode = vec4(color, 1);
    if (shadowed) material.vertexNode = withinShadowReach(box, out);
    return material;
};
