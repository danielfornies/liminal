// Needs `u_time` declared before it.
#define RIPPLE_COUNT 32

uniform vec4 u_ripples[RIPPLE_COUNT];
uniform vec4 u_wader;
uniform vec4 u_waderFlow;

// Rings spreading from where something broke the surface. Water waves disperse: long waves outrun short ones,
// so at distance d and age t the crests passing have wavenumber k = g t^2 / (4 d^2) and phase g t^2 / (4 d).
// A disturbance about `a` across (a foot, a leg) mostly raises waves near k = 1 / a, so each splash leaves a
// train of rings, longer at the front and finer behind, that runs outwards while its centre falls calm.
vec3 rippleDisturbance(vec2 position) {
    const float gravity = 9.81;
    const float size = 0.045;
    vec3 disturbance = vec3(0.0);
    for (int i = 0; i < RIPPLE_COUNT; i++) {
        vec4 ripple = u_ripples[i];
        float age = u_time - ripple.z;
        if (age <= 0.0 || age > 4.0 || ripple.w <= 0.0) continue;

        vec2 offset = position - ripple.xy;
        float distanceToCenter = length(offset) + 0.02;
        // Beyond about 0.9 m for each second of age only the faint long front of the train has arrived: let it
        // thin out to nothing there rather than pay for the rest of it.
        float front = 1.0 - smoothstep(age * 0.7 + 0.2, age * 0.95 + 0.3, distanceToCenter);
        if (front <= 0.0) continue;
        float wavenumber = gravity * age * age / (4.0 * distanceToCenter * distanceToCenter);
        float scaled = wavenumber * size;
        float band = scaled * scaled * exp(-scaled * scaled);
        float phase = wavenumber * distanceToCenter;
        float fade = ripple.w * front * exp(-age * 0.55) / sqrt(1.0 + distanceToCenter * 5.0);
        // Height goes as cos(phase) / k: its slope as sin(phase), its curvature, which focuses light, as -k cos(phase).
        disturbance.xy += (offset / distanceToCenter) * sin(phase) * band * fade * 0.42;
        disturbance.z -= cos(phase) * scaled * band * fade * 2.4;
    }
    return disturbance;
}

// How far those same rings lift the water at `position`, in metres: the height whose slope `rippleDisturbance`
// gives, cos(phase) / k of it, which is size * scaled * exp(-scaled^2) and so stays small where k does.
float rippleHeight(vec2 position) {
    const float gravity = 9.81;
    const float size = 0.045;
    float height = 0.0;
    for (int i = 0; i < RIPPLE_COUNT; i++) {
        vec4 ripple = u_ripples[i];
        float age = u_time - ripple.z;
        if (age <= 0.0 || age > 4.0 || ripple.w <= 0.0) continue;

        vec2 offset = position - ripple.xy;
        float distanceToCenter = length(offset) + 0.02;
        float wavenumber = gravity * age * age / (4.0 * distanceToCenter * distanceToCenter);
        float scaled = wavenumber * size;
        float fade = ripple.w * exp(-age * 0.55) / sqrt(1.0 + distanceToCenter * 5.0);
        height += cos(wavenumber * distanceToCenter) * size * scaled * exp(-scaled * scaled) * fade * 0.42;
    }
    return height;
}

// A smooth mound of water `shape.w` metres high (a hollow if negative), centred `shape.x` metres ahead of a body
// heading along `heading`, `shape.y` along that by `shape.z` across: h = shape.w exp(-x^2 - y^2). Gives its
// slope, the gradient of h, and as `z` how it focuses light, -0.08 times its Laplacian, as `waterDisturbance` does.
vec3 waterMound(float ahead, float across, vec2 heading, vec2 side, vec4 shape) {
    float centre = shape.x;
    float halfLength = shape.y;
    float halfWidth = shape.z;
    float x = (ahead - centre) / halfLength;
    float y = across / halfWidth;
    float h = shape.w * exp(-x * x - y * y);
    vec2 slope = h * (-2.0 * x / halfLength * heading - 2.0 * y / halfWidth * side);
    float laplacian = h * ((4.0 * x * x - 2.0) / (halfLength * halfLength) + (4.0 * y * y - 2.0) / (halfWidth * halfWidth));
    return vec3(slope, -laplacian * 0.08);
}

// Water moved by a body wading through it. Around the legs, choppy crossing wavelets and a swell heaped against
// them. Moving, a bow wave pushed up in front, a hollow drawn down behind, rougher water churned up in its lee, and
// the V of a wake as a boat leaves one (a Kelvin wake): crests across the track, of wavelength 2 pi v^2 / g, filling
// a wedge whose arms spread at 19.5 degrees either side, where shorter crests run obliquely outwards. All of it
// stands still around the body as it goes, as a wake does. `u_waderFlow.xy` is the water's own momentum, which
// lags the body's, so the wake swings round late on a turn and dies away a moment after stopping.
vec3 waderDisturbance(vec2 position) {
    float agitation = u_wader.z;
    if (agitation <= 0.0) return vec3(0.0);

    vec2 offset = position - u_wader.xy;
    float distanceToBody = length(offset) + 1e-3;
    if (distanceToBody > 3.6) return vec3(0.0);

    vec2 flow = u_waderFlow.xy;
    float speed = length(flow);
    float moving = clamp(speed / 0.85, 0.0, 1.4) * u_waderFlow.z;
    vec2 heading = flow / max(speed, 1e-3);
    vec2 side = vec2(-heading.y, heading.x);
    float ahead = dot(offset, heading);
    float across = dot(offset, side);
    float behind = -ahead;
    vec2 radial = offset / distanceToBody;
    vec3 disturbance = vec3(0.0);

    // Chop around the legs, rougher in the water churned up behind them.
    float near = 1.0 - smoothstep(0.2, 0.9, distanceToBody);
    float lee = exp(-across * across * 14.0) * smoothstep(0.0, 0.35, behind) * exp(-behind / 1.3);
    float churn = near * agitation + lee * moving * 0.7;
    if (churn > 0.002) {
        vec2 p = position * 11.0;
        float t = u_time;
        vec2 chop = vec2(
            sin(p.x * 1.3 + t * 6.1 + 2.0 * sin(p.y * 0.9 - t * 4.3)) + sin(p.y * 2.3 - t * 7.7 + 1.5 * sin(p.x * 1.7 + t * 3.1)),
            cos(p.y * 1.1 - t * 5.3 + 2.0 * sin(p.x * 1.4 + t * 3.7)) + cos(p.x * 2.1 + t * 6.9 + 1.5 * sin(p.y * 1.9 - t * 2.9))
        );
        disturbance += vec3(chop * 0.035, chop.x * chop.y * 0.35) * churn;
    }

    // Heaped against the legs all round, higher and nearer in front as they push on: h = a exp(-((r - r0) s)^2),
    // whose slope runs along the radius as -2 s^2 (r - r0) h and whose curvature is (4 s^4 (r - r0)^2 - 2 s^2) h.
    float facing = ahead / distanceToBody;
    float rim = 0.24 - 0.05 * facing * min(moving, 1.0);
    float fromRim = (distanceToBody - rim) * 9.0;
    float heap = 0.011 * agitation * (1.0 + 1.2 * max(facing, 0.0) * moving) * exp(-fromRim * fromRim);
    disturbance.xy += radial * (-162.0 * (distanceToBody - rim) * heap);
    disturbance.z += heap * (13.0 - 2100.0 * (distanceToBody - rim) * (distanceToBody - rim));
    if (moving <= 0.02) return disturbance;

    // The bow wave pushed up ahead, and the hollow left behind before the water closes in again.
    disturbance += waterMound(ahead, across, heading, side, vec4(0.3, 0.14, 0.32, 0.018 * moving));
    disturbance += waterMound(ahead, across, heading, side, vec4(-0.42, 0.3, 0.2, -0.011 * moving));

    if (behind < 0.1) return disturbance;
    float wavenumber = clamp(9.81 / max(speed * speed, 1e-3), 8.0, 32.0);
    float reach = smoothstep(0.1, 0.5, behind) * exp(-behind / 1.5) * (1.0 - smoothstep(2.8, 3.6, distanceToBody)) * moving;
    float spread = abs(across);
    float edge = 0.354 * behind;
    // Crests across the track, filling the wedge: h = a cos(k behind), its slope a k sin(k behind) along the heading.
    float transverse = 0.035 * reach * (1.0 - smoothstep(edge - 0.05, edge + 0.08, spread));
    float phase = wavenumber * behind;
    disturbance.xy += heading * sin(phase) * transverse;
    disturbance.z += cos(phase) * transverse * wavenumber * 0.08;
    // Shorter crests along each arm, running outwards and back.
    float fromArm = (spread - edge) / (0.06 + 0.12 * behind);
    float arm = exp(-fromArm * fromArm);
    float divergent = 0.05 * reach * arm;
    if (divergent > 1e-4) {
        float outward = across < 0.0 ? -1.0 : 1.0;
        float k = wavenumber * 1.8;
        phase = k * (0.5 * behind + 0.866 * spread);
        disturbance.xy += (0.5 * heading - 0.866 * outward * side) * sin(phase) * divergent;
        disturbance.z += cos(phase) * divergent * k * 0.08;
    }
    return disturbance;
}

// How the water at `position` is disturbed: `xy` its slope, `z` how much it focuses the light passing through it
// onto whatever lies below, positive under a lens of water, negative where it spreads the light thin.
vec3 waterDisturbance(vec2 position) {
    return rippleDisturbance(position) + waderDisturbance(position);
}
