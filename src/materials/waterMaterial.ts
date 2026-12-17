import { Color, DoubleSide, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import waterFragment from './glsl/water.frag.glsl?raw';
import waterVertex from './glsl/water.vert.glsl?raw';
import type { WaterSpec } from './materialCatalog';
import type { SharedUniforms } from './sharedUniforms';

/** Calm pool water: wave normals, the shared planar reflection and a see-through teal body. */
export const createWaterMaterial = (spec: WaterSpec, shared: SharedUniforms): ShaderMaterial =>
    new ShaderMaterial({
        name: 'water',
        uniforms: {
            ...UniformsUtils.clone(UniformsLib.fog),
            ...shared,
            u_waterColor: { value: new Color(spec.color) },
            u_fallbackSkyColor: { value: new Color(0.8, 0.9, 0.92) },
        },
        vertexShader: waterVertex,
        fragmentShader: waterFragment,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: true,
    });
