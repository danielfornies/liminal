import { AdditiveBlending, Color, DoubleSide } from 'three';
import {
    abs,
    cameraPosition,
    dot,
    Fn,
    floor,
    fract,
    length,
    mix,
    normalize,
    normalWorld,
    positionView,
    positionWorld,
    pow,
    smoothstep,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { hangingPosition } from '../rendering/weather/swing';
import type { VolumeSpec } from './materialSpec';
import { fadeIntoHaze } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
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
export const dustNoise = Fn(
    ([point]: [Node<'vec3'>]) => {
        const i = floor(point).toVar();
        const f = fract(point).toVar();
        const u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
        const corner = (x: number, y: number, z: number) => hash13(i.add(vec3(x, y, z)));
        return mix(
            mix(mix(corner(0, 0, 0), corner(1, 0, 0), u.x), mix(corner(0, 1, 0), corner(1, 1, 0), u.x), u.y),
            mix(mix(corner(0, 0, 1), corner(1, 0, 1), u.x), mix(corner(0, 1, 1), corner(1, 1, 1), u.x), u.y),
            u.z,
        );
    },
    { point: 'vec3', return: 'float' },
);

/** Glowing air whose light can be dimmed and recoloured as it flickers: see `AnimatedMaterial`. */
export type VolumeMaterial = MeshBasicNodeMaterial & { glow: { value: Color } };

/**
 * Glowing air, added on top of the scene: soft at its silhouette, dusty, faded by the haze. A `hanging` one
 * swings with the lamp that throws it (see `rendering/weather/swing.ts`).
 */
export const createVolumeMaterial = (spec: VolumeSpec, shared: SharedUniforms, hanging = false): VolumeMaterial => {
    const glow = uniform(new Color(spec.color).multiplyScalar(spec.intensity));
    const daylightFactor = uniform(spec.daylight ? 1 : 0);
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
        .mul(leftByDark(shared, positionWorld.xz));
    const material = new MeshBasicNodeMaterial({
        name: 'volume',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
    });
    material.colorNode = vec4(color, 1);
    if (hanging) material.positionNode = hangingPosition(shared);
    return Object.assign(material, { glow });
};
