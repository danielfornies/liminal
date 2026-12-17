#include <common>
#include <fog_pars_fragment>

uniform sampler2D u_reflectionMap;
uniform float u_reflectionIntensity;
uniform float u_time;
uniform vec3 u_waterColor;
uniform vec3 u_fallbackSkyColor;
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;

// Gradient of amplitude * sin(dot(direction, position) * frequency + time * speed).
vec2 waveSlope(vec2 position, vec2 direction, float frequency, float speed, float amplitude) {
    return direction * cos(dot(position, direction) * frequency + u_time * speed) * frequency * amplitude;
}

vec3 waterNormal(vec2 position) {
    vec2 slope = waveSlope(position, normalize(vec2(1.0, 0.3)), 1.7, 1.1, 0.02);
    slope += waveSlope(position, normalize(vec2(-0.4, 1.0)), 2.6, 1.6, 0.014);
    slope += waveSlope(position, normalize(vec2(0.7, -0.8)), 4.3, 2.1, 0.008);
    slope += waveSlope(position, normalize(vec2(-0.9, -0.2)), 7.9, 2.9, 0.004);
    slope += waveSlope(position, normalize(vec2(0.2, 0.9)), 13.0, 3.7, 0.002);
    return normalize(vec3(-slope.x, 1.0, -slope.y));
}

void main() {
    if (!gl_FrontFacing) {
        gl_FragColor = vec4(u_waterColor * 0.6, 0.55);
    } else {
        vec3 normal = waterNormal(v_worldPosition.xz);
        vec3 toCamera = normalize(cameraPosition - v_worldPosition);
        float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, toCamera), 0.0, 1.0), 5.0);
        vec2 reflectionUv = v_reflectionCoordinates.xy / v_reflectionCoordinates.w + normal.xz * 0.06;
        vec3 reflection = mix(u_fallbackSkyColor, texture2D(u_reflectionMap, reflectionUv).rgb, u_reflectionIntensity);
        // Blending gives background * (1 - alpha) + color * alpha; solve for a body tint plus a reflection.
        float transmittance = 0.7;
        float alpha = 1.0 - transmittance * (1.0 - fresnel);
        vec3 color = (u_waterColor * (1.0 - transmittance) * (1.0 - fresnel) + reflection * fresnel) / max(alpha, 1e-3);
        gl_FragColor = vec4(color, alpha);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}
