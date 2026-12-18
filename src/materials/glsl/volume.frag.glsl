#include <common>
#include <fog_pars_fragment>

uniform vec3 u_color;
uniform float u_daylightFactor;
uniform float u_daylight;
uniform float u_time;
varying vec3 v_worldPosition;
varying vec3 v_worldNormal;
varying vec2 v_uv;

// Cheap 3D value noise for drifting dust in the beam.
float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
        f.z
    );
}

void main() {
    vec3 toCamera = cameraPosition - v_worldPosition;
    float distanceToCamera = length(toCamera);
    float facing = abs(dot(normalize(v_worldNormal), toCamera / distanceToCamera));
    float silhouette = pow(facing, 2.2);
    float edges = smoothstep(0.0, 0.18, v_uv.x) * smoothstep(1.0, 0.82, v_uv.x);
    float height = smoothstep(0.0, 0.3, v_uv.y) * mix(0.5, 1.0, v_uv.y);
    float dust = 0.7 + 0.3 * noise3(v_worldPosition * 1.7 + vec3(0.0, u_time * 0.08, u_time * 0.05));
    float near = smoothstep(0.4, 2.5, distanceToCamera);
    float daylight = mix(1.0, u_daylight, u_daylightFactor);
    vec3 color = u_color * silhouette * edges * height * dust * near * daylight;
    #ifdef USE_FOG
        float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        color *= 1.0 - fogFactor;
    #endif
    gl_FragColor = vec4(color, 1.0);
}
