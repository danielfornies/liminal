uniform sampler2D u_lightOcclusion;

// How much the walls between `from` and `to`, seen from above, shut out light passing between them: 0 in
// the open, 1 behind a wall, read top-down from the map of walls around the player (see `occlusionConfig`).
// The first `margin` metres from `from` and the last 0.3 m to `to` are not read, so lamps against a wall
// still shine and a wall lit face on is lit. At most `maxSteps` (up to 40) reads, a little over every 0.18 m.
// Shared by the spots and the point lights (see `PointReach`). Needs `u_lightFieldSpan` declared before it.
float wallsBetween(vec2 from, vec2 to, float margin, float maxSteps) {
    vec2 delta = to - from;
    float range = length(delta);
    float span = range - margin - 0.3;
    if (span <= 0.0) return 0.0;

    vec2 direction = delta / range;
    vec2 start = from + direction * margin;
    float steps = clamp(ceil(span / 0.18), 1.0, min(maxSteps, 40.0));
    vec2 stride = direction * (span / steps);
    float blocked = 0.0;
    for (int index = 0; index <= 40; index++) {
        if (float(index) > steps || blocked > 0.6) break;
        blocked = max(blocked, textureLod(u_lightOcclusion, (start + stride * float(index)) / u_lightFieldSpan.x, 0.0).r);
    }
    return smoothstep(0.2, 0.6, blocked);
}
