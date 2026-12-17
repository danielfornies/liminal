import type { MeshStandardMaterial } from 'three';
import surfaceFragment from './glsl/surface.frag.glsl?raw';
import surfaceFragmentParameters from './glsl/surface.pars.frag.glsl?raw';
import surfaceVertexParameters from './glsl/surface.pars.vert.glsl?raw';
import surfaceVertex from './glsl/surface.vert.glsl?raw';
import type { StandardSpec } from './materialCatalog';
import type { SharedUniforms } from './sharedUniforms';

/** Adds planar reflection and caustics to a standard material, as its spec asks. */
export const patchSurface = (material: MeshStandardMaterial, spec: StandardSpec, shared: SharedUniforms): void => {
    const { reflection, caustics } = spec;
    if (!reflection && !caustics) return;

    material.defines = {
        ...material.defines,
        ...(reflection ? { USE_PLANAR_REFLECTION: '' } : {}),
        ...(caustics ? { USE_CAUSTICS: '' } : {}),
    };
    material.customProgramCacheKey = () => `surface:${!!reflection}:${!!caustics}`;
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
            .replace('#include <common>', `#include <common>\n${surfaceFragmentParameters}`)
            .replace('#include <opaque_fragment>', `${surfaceFragment}\n#include <opaque_fragment>`);
    };
};
