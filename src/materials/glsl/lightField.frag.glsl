#ifdef USE_LIGHT_FIELD
{
    // Sampled a little off the surface, so a wall reads the room it faces rather than the one behind it.
    vec3 fieldNormal = inverseTransformDirection(geometryNormal, viewMatrix);
    vec4 field = sampleLightField(v_worldPosition + fieldNormal * 0.6);
    irradiance = irradiance * field.a + field.rgb;
    iblIrradiance *= field.a;
    radiance *= mix(1.0, field.a, 0.8);
}
#endif
