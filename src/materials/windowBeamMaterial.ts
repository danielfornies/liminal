import { AdditiveBlending, Color, DoubleSide, Vector2, Vector4 } from 'three';
import {
    abs,
    cameraPosition,
    distance,
    exp,
    Fn,
    float,
    If,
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
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import type { WindowBeam } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { dust } from './beamMaterial';
import type { VolumeSpec } from './materialSpec';
import { fadeIntoHaze } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { namedLoop } from './nodes/namedLoop';
import { glassTint, packWindow, throughWindow, windowOpen } from './nodes/stainedLight';
import type { SharedUniforms } from './sharedUniforms';
import { hash13 } from './volumeMaterial';

/** The size of a window whose shafts are as bright as their material says, in square metres. */
const usualArea = 20;

/** How far off a window's shafts begin to fade, and where they are gone and no longer drawn. */
const fadeAway = [30, 44] as const;

/** How many places along the view ray the shafts are looked at. */
const steps = 8;

/**
 * The shafts a great window throws through dusty air: each pixel adds up, along its view ray through the block the
 * light fills, the colour of the glass wherever the light came through a lancet and not behind stone. `origin` is
 * the world corner of the beam's chunk.
 */
export const createWindowBeamMaterial = (
    spec: VolumeSpec,
    shared: SharedUniforms,
    { window, bottom, reach }: WindowBeam,
    origin: Vec2,
): MeshBasicNodeMaterial => {
    const { base, facing, slant, width, height } = window;
    const first = uniform(new Vector4(base[0] + origin[0], base[1], base[2] + origin[1], width));
    const second = uniform(new Vector4(facing[0], facing[1], slant.along, slant.down));
    const packed = uniform(new Vector4(...packWindow(window)));
    const outRange = uniform(new Vector2(...reach));
    const span = uniform(new Vector2(height, bottom));
    // The larger the window, the thinner its light is spread, so a wall of glass does not fog the room it fills.
    const spread = Math.min(1, (usualArea / (width * height)) ** 0.75);
    const glow = uniform(new Color(spec.color).multiplyScalar(spec.intensity * spread));

    const present = smoothstep(...fadeAway, distance(cameraPosition.xz, first.xz)).oneMinus();

    const color = Fn(() => {
        // Along the ray t = 0 at the eye and t = 1 at this fragment. Every bound of the block is a plane.
        const ray = positionWorld.sub(cameraPosition).toVar();
        const eye = throughWindow(first, second, cameraPosition);
        const here = throughWindow(first, second, positionWorld);
        const start = vec4(eye.at.x, eye.at.y, eye.out, cameraPosition.y).toVar();
        const along = vec4(here.at.x, here.at.y, here.out, positionWorld.y).sub(start).toVar();
        const safe = sign(along)
            .mul(max(abs(along), vec4(1e-5)))
            .add(step(abs(along), vec4(0)).mul(1e-5));
        const low = vec4(first.w.mul(-0.5), 0, outRange.x, span.y).sub(start).div(safe).toVar();
        const high = vec4(first.w.mul(0.5), span.x, outRange.y, 1e4).sub(start).div(safe).toVar();
        const nearest = min(low, high).toVar();
        const farthest = max(low, high).toVar();
        const enter = max(max(nearest.x, nearest.y), max(nearest.z, nearest.w)).toVar();
        const leave = min(min(farthest.x, farthest.y), min(farthest.z, farthest.w)).toVar();
        // From outside, the face where the ray enters draws all of it; from inside, the face where it leaves.
        const entering = abs(enter.sub(1)).lessThan(abs(leave.sub(1)));
        const drawn = entering.or(enter.lessThanEqual(0));
        const from = max(enter, 0).toVar();
        const rayLength = length(ray).toVar();
        const result = vec3(0).toVar();
        // Each ray meets two faces of the block. Only the one that draws marches it.
        If(drawn.and(leave.greaterThan(from)), () => {
            const stepSize = leave.sub(from).div(steps).toVar();
            const jitter = hash13(vec3(screenCoordinate.xy, screenCoordinate.y).add(shared.u_time));
            const total = vec3(0).toVar();
            namedLoop('shaftStep', { start: 0, end: steps }, (i) => {
                const t = from.add(float(i).add(jitter).mul(stepSize)).toVar();
                const { at, out } = throughWindow(first, second, cameraPosition.add(ray.mul(t)).toVar());
                const open = windowOpen(at, first.w, packed, out.mul(0.005).add(0.03));
                const spent = mix(1, 0.3, smoothstep(0, outRange.y, out));
                const near = smoothstep(0.3, 2.2, t.mul(rayLength));
                total.addAssign(glassTint(shared, packed, at.y.div(span.x)).mul(open.mul(spent).mul(near)));
            });
            const dustAt = (share: number) =>
                dust(shared, cameraPosition.add(ray.mul(from.add(leave.sub(from).mul(share)))));
            // Light scattered towards the eye builds up along the path but saturates, so the shafts are never a wall.
            const amount = exp(leave.sub(from).mul(rayLength).mul(-0.22)).oneMinus();
            const halfway = from.add(leave).mul(0.5).toVar();
            const hazed = fadeIntoHaze(shared, halfway.mul(rayLength));
            const lit = leftByDark(shared, cameraPosition.add(ray.mul(halfway)).xz);
            result.assign(
                total
                    .div(steps)
                    .mul(glow)
                    .mul(amount.mul(dustAt(0.25).add(dustAt(0.7)).mul(0.5)))
                    .mul(shared.u_daylight)
                    .mul(hazed)
                    .mul(lit)
                    .mul(present),
            );
        });
        return result;
    })();

    const material = new MeshBasicNodeMaterial({
        name: 'windowBeam',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
    });
    material.colorNode = vec4(color, 1);
    // Out of reach, every corner lands on one point outside the view, so no pixel is marched.
    material.vertexNode = select(present.lessThanEqual(0), vec4(0, 0, 2, 1), modelViewProjection);
    return material;
};
