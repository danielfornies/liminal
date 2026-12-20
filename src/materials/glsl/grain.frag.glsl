// Runs after the normal map: the grain laid over the surface in its own frame, across the plane it faces most,
// so it keeps to a prop or a door as it moves. Rough surfaces take most of its relief and speckle; polished
// ones mostly an unevenness in their gloss. Its smaller mipmaps hold no change, so far off it fades away.
{
    vec3 grainFacing = abs(v_objectNormal);
    vec2 grainPlane = grainFacing.x > max(grainFacing.y, grainFacing.z) ? v_objectPosition.zy
        : grainFacing.y > grainFacing.z ? v_objectPosition.xz : v_objectPosition.xy;
    vec4 fine = texture(u_grain, grainPlane * (1.0 / GRAIN_FINE_METERS)) - GRAIN_CENTRE;
    float mottle = texture(u_grain, grainPlane * (1.0 / GRAIN_BROAD_METERS) + 0.41).a - GRAIN_CENTRE;
    float rough = smoothstep(0.15, 0.85, roughnessFactor);
    vec3 grainSlope = vec3(fine.xy * mix(0.06, 0.6, rough), 1.0);
    normal = normalize(grainFrame(-vViewPosition, normal, grainPlane) * grainSlope);
    diffuseColor.rgb *= 1.0 + fine.b * mix(0.06, 0.2, rough) + mottle * 0.2;
    roughnessFactor = clamp(roughnessFactor + mottle * 0.16 + fine.b * 0.08, 0.02, 1.0);
}
