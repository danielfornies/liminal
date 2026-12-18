#include <common>
#include <fog_pars_fragment>

uniform sampler2D u_reflectionMap;
uniform float u_reflectionIntensity;
uniform float u_reflectionHeight;
uniform float u_time;
uniform float u_daylight;
uniform vec3 u_waterColor;
uniform float u_clarity;
uniform vec3 u_fallbackSkyColor;
uniform vec4 u_weather;
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;

// Gradient of amplitude * sin(dot(direction, position) * frequency + time * speed). Water waves of wavenumber k
// move at sqrt(g k); a sheltered indoor pool's are slowed to half that, so fine ripples still run ahead of the swell
// the way they do on real water instead of all drifting together.
vec2 waveSlope(vec2 position, vec2 direction, float frequency, float amplitude) {
    float speed = 0.5 * sqrt(9.81 * frequency);
    return direction * cos(dot(position, direction) * frequency + u_time * speed) * frequency * amplitude;
}

#include <water_disturbance>
#include <wetness>

// The surface normal: the pool's own swell plus `disturbance`, the slope of what has stirred it.
vec3 waterNormal(vec2 position, vec2 disturbance) {
    // A slow warp bends the crests so the swell never lines up in straight rows.
    vec2 warped = position + 0.22 * vec2(sin(position.y * 0.63 + u_time * 0.21), cos(position.x * 0.71 - u_time * 0.17));
    vec2 slope = waveSlope(warped, normalize(vec2(1.0, 0.3)), 1.7, 0.014);
    slope += waveSlope(warped, normalize(vec2(-0.4, 1.0)), 2.6, 0.011);
    slope += waveSlope(position, normalize(vec2(0.7, -0.8)), 4.3, 0.007);
    slope += waveSlope(warped, normalize(vec2(-0.9, -0.2)), 7.9, 0.0035);
    slope += waveSlope(position, normalize(vec2(0.2, 0.9)), 13.0, 0.0018);
    slope += waveSlope(warped, normalize(vec2(-0.6, -0.7)), 21.0, 0.0009);
    slope += disturbance;
    return normalize(vec3(-slope.x, 1.0, -slope.y));
}

void main() {
    vec3 disturbance = waterDisturbance(v_worldPosition.xz);
    // Rain falling on open water rings it as it does the puddles.
    float rain = atmosphereLayer(v_worldPosition.xz, 5.0).x / 3.0 * u_weather.z;
    if (v_worldPosition.y < coverAt(v_worldPosition.xz) - 0.15) rain = 0.0;
    if (rain > 0.02) disturbance.xy += rainRings(v_worldPosition.xz, rain) * 0.05;
    vec3 normal = waterNormal(v_worldPosition.xz, disturbance.xy);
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
        float onPlane = 1.0 - smoothstep(0.3, 0.8, abs(v_worldPosition.y - u_reflectionHeight));
        vec3 reflection = mix(u_fallbackSkyColor, texture2D(u_reflectionMap, reflectionUv).rgb, u_reflectionIntensity * onPlane);
        // Blending gives background * (1 - alpha) + color * alpha; solve for a body tint plus a reflection.
        float transmittance = mix(0.3, 0.82, u_clarity);
        float alpha = 1.0 - transmittance * (1.0 - fresnel);
        // The water's own colour is light scattered inside it: dark in an unlit hall, glowing where lamps shine.
        vec4 field = sampleLightField(v_worldPosition + vec3(0.0, 0.3, 0.0));
        float scattered = clamp(field.a * 0.8 + dot(field.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.7, 0.05, 1.6);
        // Crests of stirred water gather the light overhead into glints.
        vec3 glint = u_fallbackSkyColor * max(disturbance.z, 0.0) * 0.1;
        vec3 color = (u_waterColor * scattered * (1.0 - transmittance) * (1.0 - fresnel) + reflection * fresnel + glint) / max(alpha, 1e-3);
        gl_FragColor = vec4(color, alpha);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}
