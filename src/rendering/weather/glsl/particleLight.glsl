// Matches `spotCount` in sharedUniforms.ts; packed as `SpotLights` does.
#define PARTICLE_SPOT_COUNT 16
uniform vec4 u_spots[PARTICLE_SPOT_COUNT * 4];
uniform sampler2D u_lightOcclusion;

// Whether a spot's light leaving `from` reaches the air at `position` past the walls between them: a few
// reads of the map of walls (see `spotReach`), enough for a mote, which no one looks at closely.
float particleReach(vec3 from, vec3 position) {
    vec2 delta = position.xz - from.xz;
    float blocked = 0.0;
    for (int index = 1; index <= 5; index++)
        blocked = max(blocked, textureLod(u_lightOcclusion, (from.xz + delta * (float(index) / 6.0)) / u_lightFieldSpan.x, 0.0).r);
    float level = lightFieldLevel(position.xz);
    float low = 1.0 - smoothstep(level + 2.2, level + 3.4, min(from.y, position.y));
    return 1.0 - low * smoothstep(0.2, 0.6, blocked);
}

// The light of the shafts and hooded lamps near the player falling on the air at `position`, from every
// side at once: dust shows where a sunbeam crosses it, rain where it falls through a street lamp's cone,
// drips where they fall through a work lamp's beam.
vec3 particleSpots(vec3 position) {
    vec3 sum = vec3(0.0);
    for (int index = 0; index < PARTICLE_SPOT_COUNT; index++) {
        vec4 light = u_spots[index * 4 + 2];
        if (light.w < 0.0 || (light.w > 2.5 && light.w < 3.5)) continue;

        vec4 first = u_spots[index * 4];
        vec4 second = u_spots[index * 4 + 1];
        if (light.w > 3.5) {
            // A work lamp at `first.xyz` aimed along `second.xyz` for `second.w` metres, soft between the
            // slopes in the spot's fourth vector. Motes show the beam only once it has left the lamp, and
            // faintly, so those drifting just in front of it never blaze.
            vec4 shape = u_spots[index * 4 + 3];
            vec3 offset = position - first.xyz;
            float along = dot(offset, second.xyz);
            float rangeSquared = dot(offset, offset);
            if (along < 0.05 || rangeSquared > second.w * second.w) continue;
            float beam = 1.0 - smoothstep(shape.y, shape.x, length(offset - second.xyz * along) / along);
            float window = 1.0 - rangeSquared / (second.w * second.w);
            float lit = 0.05 * beam * window * window * smoothstep(0.5, 2.0, along) / (rangeSquared + 2.0);
            if (lit > 0.0) sum += light.rgb * lit * particleReach(first.xyz, position);
        } else if (light.w > 1.5) {
            // A lit pool `first` with water at `second.x`: its lamps glow up through the steam over it.
            float above = position.y - second.x;
            vec2 inside = smoothstep(first.xy - 0.3, first.xy + 0.3, position.xz) *
                (1.0 - smoothstep(first.zw - 0.3, first.zw + 0.3, position.xz));
            sum += light.rgb * 0.35 * inside.x * inside.y * exp(-max(above, 0.0) * 1.6);
        } else if (light.w < 0.5) {
            // A shaft from the opening `first` at height `second.x` down to `second.y`, sliding by `second.zw`.
            float top = second.x;
            if (position.y > top || position.y < second.y) continue;
            vec2 through = position.xz - second.zw * (top - position.y);
            vec2 inside = smoothstep(first.xy - 0.08, first.xy + 0.08, through) *
                (1.0 - smoothstep(first.zw - 0.08, first.zw + 0.08, through));
            sum += light.rgb * inside.x * inside.y;
        } else {
            // A cone from `first.xyz` down to `first.w`, soft between the slopes `second.y` and `second.x`,
            // gone past `second.z` metres.
            vec3 offset = position - first.xyz;
            float down = -offset.y;
            float rangeSquared = dot(offset, offset);
            if (down < 0.05 || position.y < first.w - 0.3 || rangeSquared > second.z * second.z) continue;
            float cone = 1.0 - smoothstep(second.y, second.x, length(offset.xz) / down);
            float window = 1.0 - rangeSquared / (second.z * second.z);
            float lit = cone * window * window / (rangeSquared + 0.3);
            if (lit > 0.0) sum += light.rgb * lit * particleReach(first.xyz, position);
        }
    }
    return sum;
}

// The light falling on the air at `position`, as a white surface there would send it to the eye: the
// sky and ground fill of the place and the fixtures' light spread through it, its sun, and the spots.
vec3 particleLight(vec3 position) {
    vec4 field = sampleLightField(position);
    vec3 fill = 0.5 * (atmosphereLayer(position.xz, 0.0).rgb + atmosphereLayer(position.xz, 1.0).rgb);
    vec3 sun = atmosphereLayer(position.xz, 2.0).rgb;
    return (fill * field.a + field.rgb + sun * 0.5 + particleSpots(position)) * RECIPROCAL_PI;
}
