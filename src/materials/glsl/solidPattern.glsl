#ifdef USE_SOLID_PATTERN
uniform vec3 u_solidColor;
uniform float u_solidScale;
uniform float u_solidAmount;
varying vec3 v_objectPosition;

float solidHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float solidNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(solidHash(i), solidHash(i + vec3(1, 0, 0)), f.x), mix(solidHash(i + vec3(0, 1, 0)), solidHash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(solidHash(i + vec3(0, 0, 1)), solidHash(i + vec3(1, 0, 1)), f.x), mix(solidHash(i + vec3(0, 1, 1)), solidHash(i + vec3(1, 1, 1)), f.x), f.y),
        f.z
    );
}

float solidFbm(vec3 p) {
    float sum = 0.0;
    float amplitude = 0.5;
    for (int octave = 0; octave < 4; octave++) {
        sum += amplitude * solidNoise(p);
        p = p * 2.03 + 1.7;
        amplitude *= 0.5;
    }
    return sum;
}

// How much of the pattern's colour shows at a point, from 0 to 1.
float solidPattern(vec3 p) {
#if SOLID_PATTERN == 0
    // Marble: thin dark veins wandering through a cloudy ground.
    float turbulence = solidFbm(p * 0.7);
    float vein = abs(sin(dot(p, vec3(0.55, 1.1, 0.35)) * 1.3 + turbulence * 7.0));
    float second = abs(sin(dot(p, vec3(-0.9, 0.4, 0.8)) * 2.1 + solidFbm(p * 1.3 + 4.0) * 6.0));
    return clamp(pow(1.0 - vein, 14.0) + 0.45 * pow(1.0 - second, 22.0) + 0.18 * (turbulence - 0.45), 0.0, 1.0);
#elif SOLID_PATTERN == 1
    // Crackle glaze: the edges of irregular cells, as a glaze crazes when it cools.
    vec3 cell = floor(p);
    vec3 local = fract(p);
    float nearest = 8.0;
    float second = 8.0;
    for (int x = -1; x <= 1; x++)
        for (int y = -1; y <= 1; y++)
            for (int z = -1; z <= 1; z++) {
                vec3 offset = vec3(float(x), float(y), float(z));
                vec3 seed = offset + vec3(solidHash(cell + offset), solidHash(cell + offset + 7.1), solidHash(cell + offset + 13.7));
                float d = length(seed - local);
                if (d < nearest) {
                    second = nearest;
                    nearest = d;
                } else if (d < second) {
                    second = d;
                }
            }
    return 1.0 - smoothstep(0.0, 0.06, second - nearest);
#else
    // Patina: blotches gathering and running down, as weather leaves them on bronze.
    float blotch = solidFbm(p * vec3(1.0, 0.45, 1.0));
    return smoothstep(0.48, 0.62, blotch + 0.08 * solidNoise(p * 6.0));
#endif
}
#endif
