uniform sampler2D tDiffuse;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec3 u_tint;
uniform float u_grainIntensity;
uniform float u_vignetteIntensity;
uniform float u_aberrationIntensity;
uniform float u_underwaterIntensity;
varying vec2 v_uv;

float noise(vec2 position) {
    return fract(sin(dot(position, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
    vec2 uv = v_uv;
    uv += vec2(sin(uv.y * 22.0 + u_time * 2.0), cos(uv.x * 18.0 + u_time * 1.7)) * 0.004 * u_underwaterIntensity;
    vec2 fromCenter = uv - 0.5;
    float radiusSquared = dot(fromCenter, fromCenter);
    vec2 aberration = fromCenter * radiusSquared * u_aberrationIntensity;
    vec3 color = vec3(
        texture2D(tDiffuse, uv - aberration).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv + aberration).b
    );
    color *= u_tint;
    color = mix(color, color * vec3(0.35, 0.75, 0.85) + vec3(0.0, 0.05, 0.07), u_underwaterIntensity);
    float vignette = smoothstep(0.9, 0.25, length(fromCenter * vec2(1.0, 0.85)));
    color *= mix(1.0, vignette, u_vignetteIntensity);
    color += (noise(uv * u_resolution + fract(u_time) * 97.0) - 0.5) * u_grainIntensity;
    gl_FragColor = vec4(color, 1.0);
}
