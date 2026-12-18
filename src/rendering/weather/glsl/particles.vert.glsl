// One mote per instance of a unit quad. Everything a mote needs is worked out here, once per corner, so
// the fragments only shape it: where it is, whether its place has any of it, how it is lit and fogged.
// Defines: SHAPE_STREAK, SHAPE_MOTE, SHAPE_PUFF, SHAPE_FLAKE or SHAPE_GLOW; DENSITY_LAYER and
// DENSITY_COMPONENT, where its density sits in the air (see `particleChannels`); and MIST for steam
// rising off pools, whose motes sit where `PoolMist` puts them instead of filling a box; FROM_SKY for
// what falls only where nothing stands overhead.

uniform float u_time;
uniform vec4 u_weather;
uniform float fogDensity;
// The eye, round which the box of air is kept.
uniform vec3 u_center;
uniform vec3 u_boxSize;
// The box's floor, below the eye.
uniform float u_boxBottom;
// How far the air has carried the motes since the start, wrapped into the box.
uniform vec3 u_travel;
// Their motion now, which streaks stretch along.
uniform vec3 u_motion;
uniform vec2 u_size;
uniform float u_wander;
uniform float u_wanderHertz;
uniform float u_fullDensity;
// Scales the place's density: rain comes and goes in showers.
uniform float u_densityScale;
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_glow;
uniform vec2 u_near;
// Radians of view one pixel spans: no mote is drawn thinner than that, or it would shimmer.
uniform float u_pixelAngle;

// Where it starts in the box, as fractions of it; or for mist, where it rises from, in the world.
attribute vec3 a_seed;
// Its threshold of density to show, its size, its phase, and a spare draw.
attribute vec4 a_random;

varying vec2 v_corner;
varying vec3 v_color;
varying float v_alpha;
varying float v_seed;

void hide() {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    v_alpha = 0.0;
}

void main() {
    float phase = a_random.z * 6.2832;
    float scale = 0.6 + 0.8 * a_random.y;
    v_seed = a_random.w;
#ifdef MIST
    // A wisp lifting off the water, spreading and thinning as it goes, then another in its place: most
    // of the steam lies low along the surface.
    float life = fract(u_time / (8.0 + 7.0 * a_random.y) + a_random.z);
    vec3 at = a_seed + vec3(0.0, 0.06 + life * life * 0.6, 0.0);
    float swirl = u_time * 0.13 + phase;
    at.xz += vec2(sin(swirl), cos(swirl * 0.83)) * 0.4 * life;
    float alpha = pow(sin(3.1416 * life), 1.5) * a_random.x * u_opacity;
    scale *= 0.7 + 0.6 * life;
#else
    vec3 boxMin = vec3(u_center.x - 0.5 * u_boxSize.x, u_center.y + u_boxBottom, u_center.z - 0.5 * u_boxSize.z);
    vec3 at = boxMin + mod(a_seed * u_boxSize + u_travel - boxMin, u_boxSize);
    float wander = u_time * u_wanderHertz * 6.2832 * (0.7 + 0.6 * a_random.y);
    at += u_wander * vec3(sin(wander + phase), 0.5 * sin(wander * 0.71 + phase * 1.7), cos(wander * 0.83 + phase * 2.3));

    // Only where its place has some, thinning towards the box's sides, floor and top.
    float density = atmosphereLayer(at.xz, DENSITY_LAYER)[DENSITY_COMPONENT] * u_densityScale / u_fullDensity;
    float alpha = smoothstep(a_random.x * 0.92, a_random.x * 0.92 + 0.08, density) * u_opacity;
    vec3 fromCenter = at - u_center;
    float top = u_center.y + u_boxBottom + u_boxSize.y;
    alpha *= 1.0 - smoothstep(0.75, 1.0, length(fromCenter.xz) / (0.5 * u_boxSize.x));
    alpha *= smoothstep(boxMin.y, boxMin.y + 0.6, at.y) * (1.0 - smoothstep(top - 0.8, top, at.y));
    #ifdef FROM_SKY
        // Under a roof, an awning or a ceiling it does not fall.
        if (at.y < coverAt(at.xz) - 0.05) alpha = 0.0;
        // Some drops catch more light than others.
        alpha *= 0.45 + 0.55 * a_random.w;
    #endif
#endif

    vec3 toEye = cameraPosition - at;
    float distance = length(toEye);
    alpha *= smoothstep(u_near.x, u_near.y, distance);
    float fog = exp(-fogDensity * fogDensity * distance * distance);
#ifdef SHAPE_GLOW
    // A firefly glows for a second or so, then goes dark for several.
    float flash = fract(u_time / (3.0 + 4.0 * a_random.w) + a_random.z);
    alpha *= smoothstep(0.0, 0.08, flash) * (1.0 - smoothstep(0.12, 0.35, flash));
    v_color = u_color * u_glow * fog;
#endif
    if (alpha < 0.002) {
        hide();
        return;
    }

#ifndef SHAPE_GLOW
    vec3 light = particleLight(at);
    #if defined(SHAPE_STREAK) || defined(SHAPE_MOTE)
        v_color = light * u_color * fog;
    #else
        // Matter, seen through the haze: the haze takes over from it as it recedes.
        v_color = light * u_color;
        alpha *= fog;
    #endif
#endif

    vec2 corner = position.xy;
    v_corner = corner * 2.0;
    float pixel = distance * u_pixelAngle;
    float width = u_size.x * scale;
    // Kept at least a pixel and a half wide, the light it catches spread over the width it is drawn.
    float drawnWidth = max(width, pixel * 1.5);
#if defined(SHAPE_STREAK) || defined(SHAPE_MOTE) || defined(SHAPE_GLOW)
    alpha *= width / drawnWidth;
#endif
    v_alpha = alpha;

#ifdef SHAPE_STREAK
    vec3 along = normalize(u_motion);
    vec3 across = cross(along, toEye);
    float acrossLength = length(across);
    if (acrossLength < 1e-4) {
        hide();
        return;
    }
    across /= acrossLength;
    float streakLength = max(u_size.y * scale, pixel * 2.0);
    vec3 world = at + across * corner.x * drawnWidth + along * corner.y * streakLength;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#else
    vec4 view = viewMatrix * vec4(at, 1.0);
    vec2 offset = corner * vec2(drawnWidth, max(u_size.y * scale, pixel * 1.5));
    #ifdef SHAPE_FLAKE
        // Tumbling: turning in the view, and narrowing as it turns edge on.
        float spin = u_time * (1.5 + 2.5 * a_random.w) + phase;
        offset.x *= 0.25 + 0.75 * abs(cos(spin * 0.7));
        offset = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * offset;
    #endif
    #if defined(SHAPE_PUFF) && !defined(MIST)
        float turn = phase + u_time * 0.05 * (a_random.w - 0.5);
        offset = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * offset;
    #endif
    view.xy += offset;
    gl_Position = projectionMatrix * view;
#endif
}
