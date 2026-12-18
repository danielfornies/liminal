// Runs after the normal map: tilts the normal (view space) and glosses the surface where water lies on it.
#if defined(USE_CONDENSATION) || defined(USE_RAIN_RINGS)
{
    vec3 wetNormal = inverseTransformDirection(normal, viewMatrix);
    bool level = wetNormal.y > 0.6;
    // Directions across the surface: x and z on a floor; along and up a wall.
    vec3 across = level ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-wetNormal.z, 0.0, wetNormal.x) + vec3(1e-5, 0.0, 0.0));
    vec3 up = level ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    vec2 plane = level ? v_worldPosition.xz : vec2(dot(v_worldPosition, across), v_worldPosition.y - v_floorPlane);
    // How many metres one pixel spans here: detail finer than a few pixels is left out, so nothing shimmers.
    float footprint = length(fwidth(plane));
    vec2 slope = vec2(0.0);
    float wet = 0.0;
#ifdef USE_CONDENSATION
    {
        // Seen from further off, the beads are only a gloss over the tile, and are not worked out at all.
        wet = u_condensation * 0.35;
        float large = 1.0 - smoothstep(0.003, 0.009, footprint);
        if (large > 0.0) {
            float small = 1.0 - smoothstep(0.0015, 0.004, footprint);
            // Thicker in some patches than others, as it gathers.
            float gathered = u_condensation * (0.25 + 1.1 * wetNoise(plane * 1.7));
            vec3 beads = condensationBeads(plane, 0.024, gathered * 0.45);
            vec3 fine = condensationBeads(plane + 0.37, 0.011, gathered * 0.35);
            slope += beads.xy * large + fine.xy * small;
            wet = mix(wet, max(beads.z * large, fine.z * small), large);
            if (!level) {
                vec3 drop = runningDrop(plane);
                float near = 1.0 - smoothstep(0.002, 0.006, footprint);
                slope += drop.xy * near;
                wet = max(wet, drop.z * near);
            }
        }
    }
#endif
#ifdef USE_RAIN_RINGS
    if (level) {
        float rain = atmosphereLayer(v_worldPosition.xz, 5.0).x / 3.0 * u_weather.z;
        // Nothing lands under cover.
        if (v_worldPosition.y < coverAt(v_worldPosition.xz) - 0.15) rain = 0.0;
        if (rain > 0.02) {
            // The rings show most in the glossy puddles; on rough ground, drops only darken it.
            float puddle = 1.0 - smoothstep(0.08, 0.4, roughnessFactor);
            float near = 1.0 - smoothstep(0.004, 0.02, footprint);
            slope += rainRings(v_worldPosition.xz, rain) * 1.4 * mix(0.25, 1.0, puddle) * near;
        }
    }
#endif
    vec3 tilted = normalize(wetNormal - (across * slope.x + up * slope.y) * 0.22);
    normal = normalize((viewMatrix * vec4(tilted, 0.0)).xyz);
    roughnessFactor = mix(roughnessFactor, 0.03, wet);
    diffuseColor.rgb *= 1.0 - 0.12 * wet;
}
#endif
