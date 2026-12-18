#include <common>
#include <fog_pars_fragment>

#define RIPPLE_COUNT 12

uniform sampler2D u_reflectionMap;
uniform float u_reflectionIntensity;
uniform float u_time;
uniform float u_daylight;
uniform vec3 u_waterColor;
uniform float u_clarity;
uniform vec3 u_fallbackSkyColor;
uniform vec4 u_ripples[RIPPLE_COUNT];
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;

// Gradient of amplitude * sin(dot(direction, position) * frequency + time * speed).
vec2 waveSlope(vec2 position, vec2 direction, float frequency, float speed, float amplitude) {
    return direction * cos(dot(position, direction) * frequency + u_time * speed) * frequency * amplitude;
}

// Rings spreading from where something broke the surface: a damped wave packet riding outwards.
vec2 rippleSlope(vec2 position) {
    vec2 slope = vec2(0.0);
    for (int i = 0; i < RIPPLE_COUNT; i++) {
        vec4 ripple = u_ripples[i];
        float age = u_time - ripple.z;
        if (age < 0.0 || age > 5.0 || ripple.w <= 0.0) continue;

        vec2 offset = position - ripple.xy;
        float distanceToCenter = length(offset) + 1e-4;
        float front = 0.12 + age * 0.85;
        float band = exp(-pow((distanceToCenter - front) * 2.6, 2.0));
        float fade = ripple.w * exp(-age * 0.9) / (1.0 + distanceToCenter * 1.5);
        slope += (offset / distanceToCenter) * sin((distanceToCenter - front) * 16.0) * band * fade * 0.4;
    }
    return slope;
}

vec3 waterNormal(vec2 position) {
    vec2 slope = waveSlope(position, normalize(vec2(1.0, 0.3)), 1.7, 1.1, 0.016);
    slope += waveSlope(position, normalize(vec2(-0.4, 1.0)), 2.6, 1.6, 0.012);
    slope += waveSlope(position, normalize(vec2(0.7, -0.8)), 4.3, 2.1, 0.007);
    slope += waveSlope(position, normalize(vec2(-0.9, -0.2)), 7.9, 2.9, 0.0035);
    slope += waveSlope(position, normalize(vec2(0.2, 0.9)), 13.0, 3.7, 0.0018);
    slope += waveSlope(position, normalize(vec2(-0.6, -0.7)), 21.0, 4.6, 0.0009);
    slope += rippleSlope(position);
    return normalize(vec3(-slope.x, 1.0, -slope.y));
}

void main() {
    vec3 normal = waterNormal(v_worldPosition.xz);
    vec3 toCamera = normalize(cameraPosition - v_worldPosition);
    if (!gl_FrontFacing) {
        // Seen from below: Snell's window lets the light in overhead; beyond it the surface mirrors the deep.
        float cosine = abs(dot(normal, toCamera));
        float window = smoothstep(0.6, 0.7, cosine);
        vec3 through = u_fallbackSkyColor * (0.5 + 0.9 * u_daylight);
        vec3 mirrored = u_waterColor * 0.3;
        gl_FragColor = vec4(mix(mirrored, through, window), mix(0.95, 0.75, window));
    } else {
        float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, toCamera), 0.0, 1.0), 5.0);
        vec2 reflectionUv = v_reflectionCoordinates.xy / v_reflectionCoordinates.w + normal.xz * 0.07;
        vec3 reflection = mix(u_fallbackSkyColor, texture2D(u_reflectionMap, reflectionUv).rgb, u_reflectionIntensity);
        // Blending gives background * (1 - alpha) + color * alpha; solve for a body tint plus a reflection.
        float transmittance = mix(0.3, 0.82, u_clarity);
        float alpha = 1.0 - transmittance * (1.0 - fresnel);
        vec3 color = (u_waterColor * (1.0 - transmittance) * (1.0 - fresnel) + reflection * fresnel) / max(alpha, 1e-3);
        gl_FragColor = vec4(color, alpha);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}
