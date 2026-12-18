import { Color, DoubleSide, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import { coverGlsl } from '../rendering/weather/CoverMap';
import fieldFogFragment from './glsl/fieldFog.frag.glsl?raw';
import waterFragment from './glsl/water.frag.glsl?raw';
import waterVertex from './glsl/water.vert.glsl?raw';
import waterDisturbance from './glsl/waterDisturbance.glsl?raw';
import wetness from './glsl/wetness.glsl?raw';
import type { WaterSpec } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';
import { airParameters } from './surfaceShader';

/** Pool water: layered wave normals, ripples where it is disturbed, the shared planar reflection, Snell's window. */
export const createWaterMaterial = (spec: WaterSpec, shared: SharedUniforms): ShaderMaterial =>
    new ShaderMaterial({
        name: 'water',
        uniforms: {
            ...UniformsUtils.clone(UniformsLib.fog),
            ...shared,
            u_waterColor: { value: new Color(spec.color) },
            u_clarity: { value: spec.clarity ?? 0.75 },
            u_fallbackSkyColor: { value: new Color(0.8, 0.9, 0.92) },
        },
        vertexShader: waterVertex,
        fragmentShader: waterFragment
            .replace('#include <water_disturbance>', waterDisturbance)
            .replace('#include <wetness>', `${coverGlsl}\n${wetness}`)
            .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${airParameters}`)
            .replace('#include <fog_fragment>', fieldFogFragment),
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: true,
    });
