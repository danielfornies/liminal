import {
    AdditiveBlending,
    Color,
    DoubleSide,
    ShaderMaterial,
    UniformsLib,
    UniformsUtils,
    Vector2,
    Vector3,
} from 'three';
import type { Beam } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import beamFragment from './glsl/beam.frag.glsl?raw';
import beamVertex from './glsl/beam.vert.glsl?raw';
import type { VolumeSpec } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';

/**
 * A slanting beam of light through dusty air, drawn as the box it fills: each pixel adds up the glow
 * along its view ray through the box, so the beam has no faces or edges, only soft sides. A shadowed
 * beam glows only where the sun's shadow map says the sun reaches. `origin` is the world corner of the
 * beam's chunk.
 */
export const createBeamMaterial = (spec: VolumeSpec, shared: SharedUniforms, beam: Beam, origin: Vec2) =>
    new ShaderMaterial({
        name: 'beam',
        uniforms: {
            ...UniformsUtils.clone(UniformsLib.fog),
            u_time: shared.u_time,
            u_daylight: shared.u_daylight,
            u_color: { value: new Color(spec.color).multiplyScalar(spec.intensity) },
            u_daylightFactor: { value: spec.daylight ? 1 : 0 },
            u_boxMin: { value: new Vector3(beam.rect.x0 + origin[0], beam.bottom, beam.rect.z0 + origin[1]) },
            u_boxMax: { value: new Vector3(beam.rect.x1 + origin[0], beam.top, beam.rect.z1 + origin[1]) },
            u_shear: { value: new Vector2(...beam.shear) },
            u_sunShadow: shared.u_sunShadow,
            u_sunShadowMatrix: shared.u_sunShadowMatrix,
        },
        defines: beam.shadowed ? { SUN_SHADOWED: '' } : {},
        vertexShader: beamVertex,
        fragmentShader: beamFragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: true,
    });
