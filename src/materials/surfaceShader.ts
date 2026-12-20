import { Color, type MeshBasicMaterial, type MeshStandardMaterial, ShaderChunk } from 'three';
import { airChannelsGlsl, rainGlsl } from '../rendering/atmosphere/atmosphereBlend';
import { coverGlsl } from '../rendering/weather/CoverMap';
import { weatherAirGlsl } from '../rendering/weather/weatherAir';
import { gustGlsl } from '../rendering/weather/wind';
import afloatVertex from './glsl/afloat.vert.glsl?raw';
import atmosphereParameters from './glsl/atmosphere.pars.glsl?raw';
import atmosphereLightsFragment from './glsl/atmosphereLights.frag.glsl?raw';
import fan from './glsl/fan.glsl?raw';
import fieldFogFragment from './glsl/fieldFog.frag.glsl?raw';
import grainFragment from './glsl/grain.frag.glsl?raw';
import grain from './glsl/grain.glsl?raw';
import lightFieldFragment from './glsl/lightField.frag.glsl?raw';
import lightFieldParameters from './glsl/lightField.pars.glsl?raw';
import solidPattern from './glsl/solidPattern.glsl?raw';
import spotsFragment from './glsl/spots.frag.glsl?raw';
import spotsParameters from './glsl/spots.pars.glsl?raw';
import surfaceFragment from './glsl/surface.frag.glsl?raw';
import surfaceFragmentParameters from './glsl/surface.pars.frag.glsl?raw';
import surfaceVertexParameters from './glsl/surface.pars.vert.glsl?raw';
import surfaceVertex from './glsl/surface.vert.glsl?raw';
import swayVertex from './glsl/sway.vert.glsl?raw';
import walls from './glsl/walls.glsl?raw';
import waterDisturbance from './glsl/waterDisturbance.glsl?raw';
import wetnessFragment from './glsl/wetness.frag.glsl?raw';
import wetness from './glsl/wetness.glsl?raw';
import { type StandardSpec, solidPatterns } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';

/** The light field and the air around the player, as one block of fragment declarations. */
export const airParameters = `${lightFieldParameters}\n${airChannelsGlsl}\n${weatherAirGlsl}\n${atmosphereParameters}\n${rainGlsl}`;

/** Replaces `search` in `source`, failing loudly if three.js no longer has it. */
const replaceOnce = (source: string, search: string, replacement: string): string => {
    if (!source.includes(search)) throw new Error(`Shader patch target missing: ${search}`);
    return source.replace(search, replacement);
};

/**
 * three.js's lighting with the air of the surface's own place: the sun (the one directional light)
 * takes its colour and strength from the atmosphere map. Every fixture's point light is stopped
 * by the walls between it and the surface (see `pointReach`), so a lamp lights its own room, not the next,
 * and counts as not reaching the surface at all where the walls shut it out.
 */
const lightsFragmentBegin = replaceOnce(
    replaceOnce(
        replaceOnce(
            ShaderChunk.lights_fragment_begin,
            'vec3 geometryNormal = normal;',
            `vec3 geometryNormal = normal;\n${atmosphereLightsFragment}`,
        ),
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= airSun;',
    ),
    'getPointLightInfo( pointLight, geometryPosition, directLight );',
    `getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) {
			directLight.color *= pointReach( UNROLLED_LOOP_INDEX, ( vec4( pointLight.position - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz, v_worldPosition, inverseTransformDirection( geometryNormal, viewMatrix ) );
			directLight.visible = directLight.color != vec3( 0.0 );
		}`,
);

/**
 * three.js's direct light, skipped where the light does not reach: three.js would shade every point light at
 * every pixel, though most lamps reach only a part of the view.
 */
const directLights = replaceOnce(
    ShaderChunk.lights_physical_pars_fragment,
    'vec3 irradiance = dotNL * directLight.color;',
    'if ( ! directLight.visible ) return;\n\tvec3 irradiance = dotNL * directLight.color;',
);

/**
 * Direct light with some of it wrapped round past the shadow line and tinted, as light soaks through marble
 * or porcelain and comes out on the far side of a form.
 */
const translucentLights = replaceOnce(
    directLights,
    'vec3 irradiance = dotNL * directLight.color;',
    `vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_TRANSLUCENCY
		float wrapped = saturate( ( dot( geometryNormal, directLight.direction ) + u_translucencyWrap ) / ( 1.0 + u_translucencyWrap ) );
		reflectedLight.directDiffuse += ( wrapped - dotNL ) * directLight.color * u_translucencyColor * BRDF_Lambert( material.diffuseColor );
	#endif`,
);

/** The pattern's colour over the surface's own, and where it is patina, a dull crust over the metal. */
const solidColorFragment = `#include <map_fragment>
#ifdef USE_SOLID_PATTERN
    float solidMix = solidPattern(v_objectPosition * u_solidScale) * u_solidAmount;
    diffuseColor.rgb = mix(diffuseColor.rgb, u_solidColor, solidMix);
#endif`;

/** The surface's normal map, then its grain, then the water lying on it. */
const normalFragment = `#include <normal_fragment_maps>\n${grainFragment}\n${wetnessFragment}`;

const solidFinishFragment = `#include <metalnessmap_fragment>
#if defined(USE_SOLID_PATTERN) && SOLID_PATTERN == 2
    metalnessFactor *= 1.0 - solidMix;
    roughnessFactor = mix(roughnessFactor, 0.9, solidMix);
#endif`;

/**
 * Lights a standard material with the air of its own place, the light field and the spots near the player
 * (see `SpotLights`), fogs it with the haze
 * along the view ray, and adds planar reflection and caustics as its spec asks.
 */
/**
 * What leaves need to sway with the wind (see `sway.vert.glsl`) and toys to ride the water (see `afloat.vert.glsl`),
 * declared only for those that do.
 */
const motionParameters = `#if defined(USE_SWAY) || defined(USE_AFLOAT)
uniform float u_time;
#endif
#ifdef USE_AFLOAT
${waterDisturbance}
// How a wave of the pool's swell (see \`waveSlope\` in \`water.frag.glsl\`) moves the water at its surface: \`y\` up and
// down by its height, \`xz\` to and fro along its heading a quarter turn behind, as each bit of water circles under it.
vec3 swellMotion(vec2 position, vec2 direction, float frequency, float amplitude) {
    float phase = dot(position, direction) * frequency + u_time * 0.5 * sqrt(9.81 * frequency);
    return vec3(direction.x * cos(phase), sin(phase), direction.y * cos(phase)) * amplitude;
}
#endif
#ifdef USE_SWAY
uniform vec4 u_weather;
uniform vec4 u_weatherWind;
uniform float u_sway;
uniform highp sampler2DArray u_atmosphere;
uniform vec4 u_atmosphereWindow;
${airChannelsGlsl}
${gustGlsl}
#endif`;

export const patchSurface = (material: MeshStandardMaterial, spec: StandardSpec, shared: SharedUniforms): void => {
    const { reflection, caustics, solid, translucency, condensation, puddles, sway, afloat } = spec;
    material.defines = {
        ...material.defines,
        USE_LIGHT_FIELD: '',
        ...(reflection ? { USE_PLANAR_REFLECTION: '' } : {}),
        ...(caustics ? { USE_CAUSTICS: '' } : {}),
        ...(solid ? { USE_SOLID_PATTERN: '', SOLID_PATTERN: solidPatterns.indexOf(solid.pattern) } : {}),
        ...(translucency ? { USE_TRANSLUCENCY: '' } : {}),
        ...(condensation ? { USE_CONDENSATION: '' } : {}),
        ...(puddles ? { USE_PUDDLES: '' } : {}),
        ...(sway ? { USE_SWAY: '' } : {}),
        ...(afloat ? { USE_AFLOAT: '' } : {}),
    };
    material.customProgramCacheKey = () =>
        `surface:${!!reflection}:${!!caustics}:${solid?.pattern ?? ''}:${!!translucency}:${!!condensation}:${!!puddles}:${!!sway}:${!!afloat}:air`;
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared, {
            u_surfaceReflection: { value: reflection?.intensity ?? 0 },
            u_causticsIntensity: { value: caustics?.intensity ?? 0 },
            u_causticsWaterLevel: { value: caustics?.waterLevel ?? 0 },
            u_solidColor: { value: new Color(solid?.color ?? '#000000') },
            u_solidScale: { value: solid?.scale ?? 1 },
            u_solidAmount: { value: solid?.amount ?? 1 },
            u_translucencyColor: { value: new Color(translucency?.color ?? '#000000') },
            u_translucencyWrap: { value: translucency?.wrap ?? 0 },
            u_condensation: { value: condensation ?? 0 },
            u_sway: { value: sway ?? 0 },
        });
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\n${surfaceVertexParameters}\n${motionParameters}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>\n${swayVertex}\n${afloatVertex}`)
            .replace('#include <project_vertex>', `#include <project_vertex>\n${surfaceVertex}`);
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>\n${surfaceFragmentParameters}\n${caustics ? waterDisturbance : ''}\n${airParameters}\n${fan}\n${walls}\n${spotsParameters}\n${grain}\n${solidPattern}\nuniform vec3 u_translucencyColor;\nuniform float u_translucencyWrap;\nuniform vec4 u_weather;\nuniform float u_rainSoak;\nuniform float u_condensation;\n${coverGlsl}\n${wetness}`,
            )
            .replace('#include <normal_fragment_maps>', normalFragment)
            .replace('#include <map_fragment>', solidColorFragment)
            .replace('#include <metalnessmap_fragment>', solidFinishFragment)
            .replace('#include <lights_physical_pars_fragment>', translucency ? translucentLights : directLights)
            .replace('#include <lights_fragment_begin>', lightsFragmentBegin)
            .replace(
                '#include <lights_fragment_maps>',
                `#include <lights_fragment_maps>\n${lightFieldFragment}\n${spotsFragment}`,
            )
            .replace('#include <opaque_fragment>', `${surfaceFragment}\n#include <opaque_fragment>`)
            .replace('#include <fog_fragment>', fieldFogFragment);
    };
};

/** The glowing face of a ventilation fan: the light behind it, cut by its turning blades. */
const fanFaceFragment = `#include <map_fragment>
{
    vec2 fanOffset = vUv - 0.5;
    float fanOpen = fanOpening(length(fanOffset) * 2.0, atan(fanOffset.y, fanOffset.x));
    diffuseColor.rgb = mix(vec3(0.006), diffuseColor.rgb, fanOpen);
}`;

/** Fogs an unlit material with the haze along the view ray; a `fan` face turns its blades over its glow. */
export const patchUnlitFog = (material: MeshBasicMaterial, shared: SharedUniforms, fanFace = false): void => {
    if (fanFace) material.defines = { ...material.defines, USE_UV: '' };
    material.customProgramCacheKey = () => (fanFace ? 'unlit:air:fan' : 'unlit:air');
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
        if (fanFace)
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', `#include <common>\nuniform float u_time;\n${fan}`)
                .replace('#include <map_fragment>', fanFaceFragment);
    };
};
