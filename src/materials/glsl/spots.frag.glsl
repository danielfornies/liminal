#ifdef USE_LIGHT_FIELD
{
    vec3 spotNormal = inverseTransformDirection(normal, viewMatrix);
    vec3 surfaceNormal = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    // Fans' light is kept apart: their blades shade everything else that lights the surface, not it.
    vec3 fanLight = vec3(0.0);
    float fanShade = 1.0;
    for (int index = 0; index < SPOT_COUNT; index++) {
        vec4 light = u_spots[index * 4 + 2];
        if (light.w < 0.0) continue;

        vec4 first = u_spots[index * 4];
        vec4 second = u_spots[index * 4 + 1];
        if (light.w < 0.5)
            irradiance += light.rgb * spotShaft(first, second, u_spots[index * 4 + 3], v_worldPosition, spotNormal);
        else if (light.w < 1.5) {
            float lit = spotCone(first, second, v_worldPosition, spotNormal);
            irradiance += light.rgb * lit;
            // Wet with rain, the surface mirrors the lamp: a glint, drawn out into a shimmer by the rings.
            if (rainGloss > 0.0 && lit > 0.0) {
                vec3 toLamp = normalize((viewMatrix * vec4(first.xyz - v_worldPosition, 0.0)).xyz);
                reflectedLight.directSpecular += rainGloss * light.rgb * lit * BRDF_GGX(toLamp, geometryViewDir, normal, material);
            }
        }
        else if (light.w < 2.5)
            irradiance += spotPool(first, second, light.rgb, v_worldPosition, spotNormal, surfaceNormal);
        else if (light.w < 3.5)
            fanLight += light.rgb * spotFan(first, second, u_spots[index * 4 + 3], v_worldPosition, spotNormal, fanShade);
        else
            irradiance += light.rgb * spotFlood(first, second, u_spots[index * 4 + 3], v_worldPosition, spotNormal);
    }
    irradiance = irradiance * fanShade + fanLight;
    iblIrradiance *= fanShade;
    radiance *= fanShade;
    reflectedLight.directDiffuse *= fanShade;
    reflectedLight.directSpecular *= fanShade;
}
#endif
