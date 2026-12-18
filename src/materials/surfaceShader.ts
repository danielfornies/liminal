import type { MeshStandardMaterial } from 'three';
import fieldFogFragment from './glsl/fieldFog.frag.glsl?raw';
import lightFieldFragment from './glsl/lightField.frag.glsl?raw';
import lightFieldParameters from './glsl/lightField.pars.glsl?raw';
import surfaceFragment from './glsl/surface.frag.glsl?raw';
import surfaceFragmentParameters from './glsl/surface.pars.frag.glsl?raw';
import surfaceVertexParameters from './glsl/surface.pars.vert.glsl?raw';
import surfaceVertex from './glsl/surface.vert.glsl?raw';
import type { StandardSpec } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';

/**
 * Lights a standard material with the light field, and adds planar reflection and caustics as its spec
 * asks.
 */
export const patchSurface = (material: MeshStandardMaterial, spec: StandardSpec, shared: SharedUniforms): void => {
    const { reflection, caustics } = spec;
    material.defines = {
        ...material.defines,
        USE_LIGHT_FIELD: '',
        ...(reflection ? { USE_PLANAR_REFLECTION: '' } : {}),
        ...(caustics ? { USE_CAUSTICS: '' } : {}),
    };
    material.customProgramCacheKey = () => `surface:${!!reflection}:${!!caustics}:field`;
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared, {
            u_surfaceReflection: { value: reflection?.intensity ?? 0 },
            u_causticsIntensity: { value: caustics?.intensity ?? 0 },
            u_causticsWaterLevel: { value: caustics?.waterLevel ?? 0 },
        });
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\n${surfaceVertexParameters}`)
            .replace('#include <project_vertex>', `#include <project_vertex>\n${surfaceVertex}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${surfaceFragmentParameters}\n${lightFieldParameters}`)
            .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${lightFieldFragment}`)
            .replace('#include <opaque_fragment>', `${surfaceFragment}\n#include <opaque_fragment>`)
            .replace('#include <fog_fragment>', fieldFogFragment);
    };
};
