import {
    abs,
    cameraPosition,
    dot,
    Fn,
    fract,
    length,
    mix,
    normalize,
    normalWorld,
    positionView,
    positionWorld,
    pow,
    smoothstep,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { Motion } from '../types/machinery';
import { addedLight } from './addedLight';
import { movedPosition } from './movedPosition';
import { fadeIntoHaze } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { latticeNoise } from './nodes/latticeNoise';
import { leftUnderTiredLamp } from './nodes/tiredLamp';
import type { PaintTable } from './PaintTable';
import type { SharedUniforms } from './sharedUniforms';

export const hash13 = Fn(
    ([point]: [Node<'vec3'>]) => {
        const p = fract(point.mul(0.1031)).toVar();
        p.addAssign(dot(p, p.zyx.add(31.32)));
        return fract(p.x.add(p.y).mul(p.z));
    },
    { point: 'vec3', return: 'float' },
);

/** Cheap 3D value noise for drifting dust in the beam. */
export const dustNoise = Fn(([point]: [Node<'vec3'>]) => latticeNoise(point, (at) => hash13(at)), {
    point: 'vec3',
    return: 'float',
});

/**
 * Glowing air, added on top of the scene: soft at its silhouette, dusty, faded by the haze. Its `motion` has it
 * swing with the lamp that throws it. Its colour, and how far it fades with
 * the day, come from its row of `paints`.
 */
export const createVolumeMaterial = (
    paints: PaintTable,
    shared: SharedUniforms,
    motion: Motion = 'still',
): MeshBasicNodeMaterial => {
    const { color: glow, extra: daylightFactor } = paints.read();
    const { u_time, u_daylight } = shared;
    const toCamera = cameraPosition.sub(positionWorld).toVar();
    const distanceToCamera = length(toCamera).toVar();
    const facing = abs(dot(normalize(normalWorld), toCamera.div(distanceToCamera)));
    const silhouette = pow(facing, 2.2);
    const across = uv();
    const edges = smoothstep(0, 0.18, across.x).mul(smoothstep(1, 0.82, across.x));
    const height = smoothstep(0, 0.3, across.y).mul(mix(0.5, 1, across.y));
    const drift = vec3(0, u_time.mul(0.08), u_time.mul(0.05));
    const dust = dustNoise(positionWorld.mul(1.7).add(drift)).mul(0.3).add(0.7);
    const near = smoothstep(0.4, 2.5, distanceToCamera);
    const daylight = mix(1, u_daylight, daylightFactor);
    const color = glow
        .mul(silhouette)
        .mul(edges)
        .mul(height)
        .mul(dust)
        .mul(near)
        .mul(daylight)
        .mul(fadeIntoHaze(shared, positionView.z.negate()))
        .mul(leftByDark(shared, positionWorld.xz))
        .mul(leftUnderTiredLamp(shared, positionWorld));
    const material = new MeshBasicNodeMaterial({
        name: 'volume',
        ...addedLight,
    });
    material.colorNode = vec4(color, 1);
    material.positionNode = movedPosition(shared, motion);
    return material;
};
