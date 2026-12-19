// Runs after `begin_vertex`: leaves and fronds lean and stir with the wind where it reaches them, more
// the higher they stand above their floor, leaning further as each gust front sweeps through them and as
// hard as the weather blows (`u_weather.w`).
#ifdef USE_SWAY
{
    vec3 swayAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vec2 swayAir = (swayAt.xz - u_atmosphereWindow.xy) / u_atmosphereWindow.z;
    float exposure = textureLod(u_atmosphere, vec3(swayAir, AIR_WIND_LAYER), 0.0)[AIR_WIND_COMPONENT];
    if (exposure > 0.01) {
        float height = max(swayAt.y - modelMatrix[3].y, 0.0);
        float reach = u_sway * exposure * clamp(height / 6.0, 0.12, 1.0) * clamp(u_weather.w, 0.3, 2.5);
        float gust = windGustAt(swayAt.xz);
        // Each tree and frond answers at its own phase, so the canopy ripples rather than moving as one.
        float stir = dot(swayAt, vec3(0.73, 0.31, 0.57));
        float lean = 0.25 + gust * 0.75 + 0.18 * sin(u_time * 1.1 + stir);
        vec3 flutter = vec3(sin(u_time * 3.7 + stir * 5.0), 0.5 * sin(u_time * 4.3 + stir * 3.0), cos(u_time * 3.1 + stir * 4.0));
        transformed.xz += u_weather.xy * reach * lean;
        transformed += flutter * reach * (0.12 + 0.3 * gust);
    }
}
#endif
