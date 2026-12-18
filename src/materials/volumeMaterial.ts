import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import volumeFragment from './glsl/volume.frag.glsl?raw';
import volumeVertex from './glsl/volume.vert.glsl?raw';
import type { VolumeSpec } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';

/** Glowing air, added on top of the scene: soft at its silhouette, dusty, faded by fog. */
export const createVolumeMaterial = (spec: VolumeSpec, shared: SharedUniforms): ShaderMaterial =>
    new ShaderMaterial({
        name: 'volume',
        uniforms: {
            ...UniformsUtils.clone(UniformsLib.fog),
            u_time: shared.u_time,
            u_daylight: shared.u_daylight,
            u_color: { value: new Color(spec.color).multiplyScalar(spec.intensity) },
            u_daylightFactor: { value: spec.daylight ? 1 : 0 },
        },
        vertexShader: volumeVertex,
        fragmentShader: volumeFragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: true,
    });
