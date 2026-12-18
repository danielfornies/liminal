uniform highp sampler3D u_lightField;
uniform vec4 u_lightFieldSpan;
uniform float u_lightFieldStrength;
// Matches `lightFieldConfig.slots` and `lightFieldLevelVectors`.
#define LIGHT_FIELD_SLOTS 10
uniform vec4 u_lightFieldLevels[25];

// The floor plane of the chunk whose cells hold `position`: each chunk is baked from its own floor up.
float lightFieldLevel(vec2 position) {
    float chunk = u_lightFieldSpan.x / float(LIGHT_FIELD_SLOTS);
    // mod() can round up to the slot count itself; never read past the levels.
    ivec2 slot = clamp(ivec2(mod(floor(position / chunk), float(LIGHT_FIELD_SLOTS))), 0, LIGHT_FIELD_SLOTS - 1);
    int index = slot.x + slot.y * LIGHT_FIELD_SLOTS;
    return u_lightFieldLevels[index / 4][index % 4];
}

// The light field at a world position: fixture light in rgb, the factor on the ambient fill in a.
vec4 sampleLightField(vec3 position) {
    vec3 coordinates = vec3(
        position.x / u_lightFieldSpan.x,
        (position.y - lightFieldLevel(position.xz) - u_lightFieldSpan.y) / u_lightFieldSpan.z,
        position.z / u_lightFieldSpan.x
    );
    vec4 texel = texture(u_lightField, coordinates);
    return vec4(texel.rgb * texel.rgb * u_lightFieldSpan.w * u_lightFieldStrength, texel.a * 2.0);
}

