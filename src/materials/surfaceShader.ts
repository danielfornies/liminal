import { type MeshBasicMaterial, type MeshStandardMaterial, ShaderChunk } from 'three';
import atmosphereParameters from './glsl/atmosphere.pars.glsl?raw';
import atmosphereLightsFragment from './glsl/atmosphereLights.frag.glsl?raw';
import fieldFogFragment from './glsl/fieldFog.frag.glsl?raw';
import lightFieldFragment from './glsl/lightField.frag.glsl?raw';
import lightFieldParameters from './glsl/lightField.pars.glsl?raw';
import surfaceFragment from './glsl/surface.frag.glsl?raw';
import surfaceFragmentParameters from './glsl/surface.pars.frag.glsl?raw';
import surfaceVertexParameters from './glsl/surface.pars.vert.glsl?raw';
import surfaceVertex from './glsl/surface.vert.glsl?raw';
import waterDisturbance from './glsl/waterDisturbance.glsl?raw';
import type { StandardSpec } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';

/** The light field and the air around the player, as one block of fragment declarations. */
export const airParameters = `${lightFieldParameters}\n${atmosphereParameters}`;

/** Replaces `search` in `source`, failing loudly if three.js no longer has it. */
const replaceOnce = (source: string, search: string, replacement: string): string => {
    if (!source.includes(search)) throw new Error(`Shader patch target missing: ${search}`);
    return source.replace(search, replacement);
};

/**
 * three.js's lighting with the air of the surface's own place: the sun (the one directional light)
 * takes its colour and strength from the atmosphere map.
 */
const lightsFragmentBegin = replaceOnce(
    replaceOnce(
        ShaderChunk.lights_fragment_begin,
        'vec3 geometryNormal = normal;',
        `vec3 geometryNormal = normal;\n${atmosphereLightsFragment}`,
    ),
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= airSun;',
);

/**
 * Lights a standard material with the air of its own place and the light field, fogs it with the haze
 * along the view ray, and adds planar reflection and caustics as its spec asks.
 */
export const patchSurface = (material: MeshStandardMaterial, spec: StandardSpec, shared: SharedUniforms): void => {
    const { reflection, caustics } = spec;
    material.defines = {
        ...material.defines,
        USE_LIGHT_FIELD: '',
        ...(reflection ? { USE_PLANAR_REFLECTION: '' } : {}),
        ...(caustics ? { USE_CAUSTICS: '' } : {}),
    };
    material.customProgramCacheKey = () => `surface:${!!reflection}:${!!caustics}:air`;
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
            .replace(
                '#include <common>',
                `#include <common>\n${surfaceFragmentParameters}\n${caustics ? waterDisturbance : ''}\n${airParameters}`,
            )
            .replace('#include <lights_fragment_begin>', lightsFragmentBegin)
            .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${lightFieldFragment}`)
            .replace('#include <opaque_fragment>', `${surfaceFragment}\n#include <opaque_fragment>`)
            .replace('#include <fog_fragment>', fieldFogFragment);
    };
};

/** Fogs an unlit material, such as a glowing panel, with the haze of the places between it and the eye. */
export const patchUnlitFog = (material: MeshBasicMaterial, shared: SharedUniforms): void => {
    material.customProgramCacheKey = () => 'unlit:air';
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 v_worldPosition;')
            .replace(
                '#include <project_vertex>',
                '#include <project_vertex>\nv_worldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            );
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 v_worldPosition;\n${airParameters}`)
            .replace('#include <fog_fragment>', fieldFogFragment);
    };
};
