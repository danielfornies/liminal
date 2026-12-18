#ifdef USE_CAUSTICS
{
    float height = v_worldPosition.y - v_floorPlane;
    float submerged = smoothstep(u_causticsWaterLevel - 0.02, u_causticsWaterLevel - 0.35, height);
    vec2 causticsPosition = v_worldPosition.xz * 0.55;
    float first = causticPattern(causticsPosition, u_time * 0.6);
    float second = causticPattern(causticsPosition + vec2(0.37, 0.11), u_time * 0.6 + 1.3);
    vec3 caustics = vec3(first * 0.9, (first + second) * 0.5, second * 1.1);
    outgoingLight += diffuseColor.rgb * caustics * u_causticsIntensity * submerged;
    // Ripples and churn overhead sweep bands of focused light and shadow across the floor, stronger the deeper it lies.
    float depthBelow = clamp((u_causticsWaterLevel - height) * 1.2, 0.0, 1.5);
    float focus = waterDisturbance(v_worldPosition.xz).z * depthBelow * submerged;
    outgoingLight *= 1.0 + clamp(focus * u_causticsIntensity * 0.9, -0.45, 1.2);
}
#endif
#ifdef USE_PLANAR_REFLECTION
{
    vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
    float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
    vec2 reflectionUv = v_reflectionCoordinates.xy / v_reflectionCoordinates.w + worldNormal.xz * 0.04;
    vec3 reflection = textureLod(u_reflectionMap, reflectionUv, roughnessFactor * 9.0).rgb;
    float gloss = pow(clamp(1.0 - roughnessFactor, 0.0, 1.0), 2.0);
    // The mirror is drawn for one plane; floors on other levels would show it in the wrong place.
    float onPlane = 1.0 - smoothstep(0.2, 0.6, abs(v_worldPosition.y - u_reflectionHeight));
    float amount = clamp(fresnel * gloss * u_surfaceReflection * u_reflectionIntensity * onPlane * 1.6, 0.0, 1.0);
    outgoingLight = mix(outgoingLight, reflection, amount);
}
#endif
