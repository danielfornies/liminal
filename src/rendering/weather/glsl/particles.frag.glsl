varying vec2 v_corner;
varying vec3 v_color;
varying float v_alpha;
varying float v_seed;
uniform float u_time;

#ifdef SHAPE_PUFF
float puffHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float puffNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(puffHash(i), puffHash(i + vec2(1.0, 0.0)), f.x), mix(puffHash(i + vec2(0.0, 1.0)), puffHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
#endif

void main() {
    float radiusSquared = dot(v_corner, v_corner);
#if defined(SHAPE_STREAK)
    // Thin across, tapering at both ends.
    float shape = (1.0 - v_corner.x * v_corner.x) * (1.0 - smoothstep(0.35, 1.0, abs(v_corner.y)));
#elif defined(SHAPE_PUFF)
    // A soft round wisp, torn by noise that drifts through it; mist lies in long strands.
    #ifdef MIST
        vec2 drift = v_corner * vec2(1.1, 3.2) + vec2(v_seed * 17.0 + u_time * 0.05, v_seed * 9.0);
    #else
        vec2 drift = v_corner * 1.6 + vec2(v_seed * 17.0, v_seed * 9.0 - u_time * 0.12);
    #endif
    float torn = 0.55 * puffNoise(drift) + 0.45 * puffNoise(drift * 2.3 + 4.1);
    float shape = pow(max(1.0 - radiusSquared, 0.0), 1.6) * smoothstep(0.2, 0.8, torn);
#elif defined(SHAPE_FLAKE)
    float shape = 1.0 - smoothstep(0.55, 1.0, radiusSquared);
#else
    float shape = exp(-radiusSquared * 4.0) * step(radiusSquared, 1.0);
#endif
    float alpha = v_alpha * shape;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(v_color, alpha);
}
