#ifdef USE_LIGHT_FIELD
{
    // The sky and ground fill of the place this surface stands in, not of wherever the player is.
    irradiance += mix(airGround.rgb, airSky.rgb, 0.5 * atmosphereNormal.y + 0.5);
    iblIrradiance *= airSky.a;
    radiance *= airSky.a;
    // Sampled a little off the surface, so a wall reads the room it faces rather than the one behind it.
    vec4 field = sampleLightField(v_worldPosition + atmosphereNormal * 0.6);
    irradiance = irradiance * field.a + field.rgb;
    iblIrradiance *= field.a;
    radiance *= mix(1.0, field.a, 0.9);
}
#endif
