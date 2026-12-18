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

