#ifdef USE_LIGHT_FIELD
{
    vec3 spotNormal = inverseTransformDirection(normal, viewMatrix);
    for (int index = 0; index < SPOT_COUNT; index++) {
        vec4 light = u_spots[index * 4 + 2];
        if (light.w < 0.0) continue;

        vec4 first = u_spots[index * 4];
        vec4 second = u_spots[index * 4 + 1];
        if (light.w < 0.5)
            irradiance += light.rgb * spotShaft(first, second, u_spots[index * 4 + 3], v_worldPosition, spotNormal);
        else if (light.w < 1.5)
            irradiance += light.rgb * spotCone(first, second, v_worldPosition, spotNormal);
        else if (light.w < 2.5)
            irradiance += spotPool(first, second, light.rgb, v_worldPosition, spotNormal);
        else
            irradiance += light.rgb * spotFan(first, second, u_spots[index * 4 + 3], v_worldPosition, spotNormal);
    }
}
#endif
