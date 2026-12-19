// Runs after the normal map: tilts the normal (view space), and glosses and darkens the surface where water
// lies on it. Condensation is the material's own; rain reaches whatever it falls on, wherever it falls near
// the player (`u_rainSoak`), and costs nothing anywhere else.
// How much the rain has left the surface a mirror, from 0 to 1: the hooded lamps glint in it (`spots.frag.glsl`).
float rainGloss = 0.0;
{
    vec3 wetNormal = inverseTransformDirection(normal, viewMatrix);
    vec3 surfaceNormal = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    bool level = wetNormal.y > 0.6;
    // Directions across the surface: x and z on a floor; along and up a wall.
    vec3 across = level ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-wetNormal.z, 0.0, wetNormal.x) + vec3(1e-5, 0.0, 0.0));
    vec3 up = level ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    vec2 plane = level ? v_worldPosition.xz : vec2(dot(v_worldPosition, across), v_worldPosition.y - v_floorPlane);
    // How many metres one pixel spans here: detail finer than a few pixels is left out, so nothing shimmers.
    float footprint = length(fwidth(plane));
    vec2 slope = vec2(0.0);
    // How glossy the water leaves it, how far it fills the surface's own bumps, and how much darker it
    // soaks it, each from 0 to 1.
    float wet = 0.0;
    float flooded = 0.0;
    float soaked = 0.0;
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
                vec3 drop = runningDrop(plane, 0.16, 0.05);
                float near = 1.0 - smoothstep(0.002, 0.006, footprint);
                slope += drop.xy * near;
                wet = max(wet, drop.z * near);
            }
        }
    }
#endif
    if (u_rainSoak > 0.0) {
        // How soaked it is here, from 0 to 1: as much as the place lets the rain in, as long as it has fallen.
        float soak = min(1.0, rainAt(v_worldPosition.xz) * 0.5) * u_rainSoak;
        // Faces turned down, and whatever stands under cover, stay dry. An upright face is looked at a
        // little way out from itself, past the texel of the map its own top fills.
        if (soak > 0.01)
            soak *= smoothstep(-0.3, 0.1, surfaceNormal.y) * openSkyAt(v_worldPosition + vec3(surfaceNormal.x, 0.0, surfaceNormal.z) * 0.4);
        if (soak > 0.01) {
            float facingUp = smoothstep(0.75, 0.95, surfaceNormal.y);
            // Upright faces turned into the wind take more of the rain than those in its lee.
            soak *= mix(0.55 + 0.45 * clamp(-dot(surfaceNormal.xz, u_weather.xy), 0.0, 1.0), 1.0, facingUp);
            float falling = min(1.0, rainAt(v_worldPosition.xz) / 3.0 * u_weather.z) * soak / max(u_rainSoak, 1e-3);
            // Porous, rough surfaces darken as they soak it up; metal and gloss only take a film.
            float porous = (0.12 + 0.38 * roughnessFactor) * (1.0 - metalnessFactor);
            // Water stands where the surface is already glossy and level, and in the hollows of the ground.
            float standing = (1.0 - smoothstep(0.08, 0.4, roughnessFactor)) * facingUp;
#ifdef USE_PUDDLES
            vec2 puddle = puddleAt(v_worldPosition.xz, u_rainSoak) * smoothstep(0.95, 0.99, surfaceNormal.y);
            standing = max(standing, puddle.x);
            porous += 0.12 * puddle.y;
#endif
            // A film of water over all of it, thicker on what lies level than on what stands upright.
            float film = soak * mix(0.5, 0.85, facingUp);
            roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.16), film);
            wet = max(wet, standing * soak);
            rainGloss = max(film, standing * soak);
            flooded = max(flooded, soak * max(standing, 0.4 * facingUp));
            soaked = max(soaked, soak * (porous + 0.12 * standing));
            float near = 1.0 - smoothstep(0.004, 0.02, footprint);
            // The drops ring whatever lies level, most clearly where water stands on it.
            if (facingUp > 0.0 && near > 0.0)
                slope += rainRings(v_worldPosition.xz, falling) * 1.4 * mix(0.5, 1.0, standing) * facingUp * near;
            // And run down what stands upright, faster than condensation crawls, in every few metres of height.
            float closeBy = 1.0 - smoothstep(0.002, 0.006, footprint);
            if (!level && closeBy > 0.0) {
                vec3 drop = runningDrop(vec2(plane.x, mod(plane.y, 5.0)), 0.1 + 0.3 * falling, 0.35);
                slope += drop.xy * closeBy * soak;
                wet = max(wet, drop.z * closeBy * soak);
            }
        }
    }
    vec3 settled = normalize(mix(wetNormal, surfaceNormal, flooded));
    vec3 tilted = normalize(settled - (across * slope.x + up * slope.y) * 0.22);
    normal = normalize((viewMatrix * vec4(tilted, 0.0)).xyz);
    roughnessFactor = mix(roughnessFactor, 0.03, wet);
    diffuseColor.rgb *= (1.0 - 0.12 * wet) * (1.0 - soaked);
}
