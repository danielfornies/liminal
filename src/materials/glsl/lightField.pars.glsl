uniform highp sampler3D u_lightField;
uniform vec4 u_lightFieldSpan;
uniform float u_lightFieldStrength;

// The light field at a world position: fixture light in rgb, the factor on the ambient fill in a.
vec4 sampleLightField(vec3 position) {
    vec3 coordinates = vec3(
        position.x / u_lightFieldSpan.x,
        (position.y - u_lightFieldSpan.y) / u_lightFieldSpan.z,
        position.z / u_lightFieldSpan.x
    );
    vec4 texel = texture(u_lightField, coordinates);
    return vec4(texel.rgb * texel.rgb * u_lightFieldSpan.w * u_lightFieldStrength, texel.a * 2.0);
}

// How brightly the haze between the eye and `position` is lit, as a factor on the fog colour: haze in a
// dark wing is dark, haze under working lights glows.
float hazeLight(vec3 position) {
    vec4 near = sampleLightField(mix(cameraPosition, position, 0.3));
    vec4 far = sampleLightField(mix(cameraPosition, position, 0.75));
    float glow = dot(near.rgb + far.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.06;
    return clamp(0.5 * (near.a + far.a) + glow, 0.22, 1.05);
}
