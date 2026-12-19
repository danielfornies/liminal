// Needs `u_time` declared before it.
#define RIPPLE_COUNT 24

uniform vec4 u_ripples[RIPPLE_COUNT];
uniform vec4 u_wader;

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
        float wavenumber = gravity * age * age / (4.0 * distanceToCenter * distanceToCenter);
        float scaled = wavenumber * size;
        float band = scaled * scaled * exp(-scaled * scaled);
        float phase = wavenumber * distanceToCenter;
        float fade = ripple.w * exp(-age * 0.55) / sqrt(1.0 + distanceToCenter * 5.0);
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

// Water churned by legs pushing through it: choppy, crossing wavelets and a swell heaped against the body.
vec3 waderDisturbance(vec2 position) {
    float agitation = u_wader.z;
    if (agitation <= 0.0) return vec3(0.0);

    vec2 offset = position - u_wader.xy;
    float distanceToBody = length(offset) + 1e-3;
    float near = smoothstep(0.9, 0.2, distanceToBody);
    if (near <= 0.0) return vec3(0.0);

    vec2 p = position * 11.0;
    float t = u_time;
    vec2 chop = vec2(
        sin(p.x * 1.3 + t * 6.1 + 2.0 * sin(p.y * 0.9 - t * 4.3)) + sin(p.y * 2.3 - t * 7.7 + 1.5 * sin(p.x * 1.7 + t * 3.1)),
        cos(p.y * 1.1 - t * 5.3 + 2.0 * sin(p.x * 1.4 + t * 3.7)) + cos(p.x * 2.1 + t * 6.9 + 1.5 * sin(p.y * 1.9 - t * 2.9))
    );
    float heap = exp(-pow((distanceToBody - 0.24) * 9.0, 2.0));
    vec2 slope = chop * 0.035 + (offset / distanceToBody) * heap * 0.12;
    return vec3(slope, chop.x * chop.y * 0.35) * agitation * near;
}

// How the water at `position` is disturbed: `xy` its slope, `z` how much it focuses the light passing through it
// onto whatever lies below, positive under a lens of water, negative where it spreads the light thin.
vec3 waterDisturbance(vec2 position) {
    return rippleDisturbance(position) + waderDisturbance(position);
}
