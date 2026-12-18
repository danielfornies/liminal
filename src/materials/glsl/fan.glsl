// A ventilation fan's blades, shared by its glowing face and the light it throws, so the two turn as one.
#define FAN_BLADES 5.0
#define FAN_SPEED 1.7

// How open a fan is at `radius` (0 at its hub, 1 at its rim) and `angle`, its blades turning with time:
// 1 where the light behind it shines through, 0 on the hub, the blades and the guard's rings.
float fanOpening(float radius, float angle) {
    float turned = (angle - u_time * FAN_SPEED) * FAN_BLADES / 6.2831853 + radius * 0.4;
    float gap = smoothstep(0.17, 0.25, abs(fract(turned) - 0.5));
    float hub = smoothstep(0.22, 0.28, radius);
    float rim = 1.0 - smoothstep(0.93, 1.0, radius);
    float guard = mix(0.5, 1.0, smoothstep(0.03, 0.08, abs(fract(radius * 3.5) - 0.5)));
    return gap * hub * rim * guard;
}
