// A raindrop bursting where it lands, on the ground or on top of whatever stands in the rain: one instance
// of a unit quad, a crown of droplets thrown up and falling back, then another somewhere else. The spots are
// fixed in the world, in a square kept round the eye, so walking never drags them along.
// Defines: COVER_TEXEL, the metres one texel of the map of what stands overhead spans.

uniform float u_time;
uniform vec4 u_weather;
uniform float u_rainSoak;
uniform float fogDensity;
// The eye, round which the square of landing spots is kept, and its width in metres.
uniform vec3 u_center;
uniform float u_span;
// Seconds a burst lasts, about.
uniform float u_lifeSeconds;
// Metres across a crown, and a droplet's radius in it.
uniform float u_size;
uniform float u_dropletRadius;
uniform vec3 u_color;
uniform float u_opacity;
uniform vec2 u_near;
// Radians of view one pixel spans: no droplet is drawn smaller than that, or it would shimmer.
uniform float u_pixelAngle;

// Where its landing spots start, as fractions of the square.
attribute vec3 a_seed;
// Its threshold of rain to show, its size, its phase, and a spare draw for the shape of its crown.
attribute vec4 a_random;

varying vec2 v_corner;
varying vec3 v_color;
varying float v_alpha;
varying float v_age;
varying float v_seed;
// A droplet's radius, as a share of the quad's half width, and how much of world up shows on screen.
varying float v_droplet;
varying float v_upright;

void hide() {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    v_alpha = 0.0;
}

vec2 splashHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
}

void main() {
    float cycles = u_time / (u_lifeSeconds * (0.75 + 0.5 * a_random.y)) + a_random.z;
    float round = floor(cycles);
    v_age = fract(cycles);
    v_seed = fract(a_random.w + round * 0.618034);
    // Each round lands somewhere new.
    vec2 spot = splashHash(a_seed.xy * 977.0 + round * vec2(1.618, 2.414)) * u_span;
    vec2 low = u_center.xz - 0.5 * u_span;
    vec2 xz = low + mod(spot - low, u_span);

    // As many land as it rains there, and none beyond the square or outside the map of what stands overhead.
    float falling = rainAt(xz) / 3.0 * u_weather.z * step(0.0001, u_rainSoak);
    float alpha = smoothstep(a_random.x * 0.92, a_random.x * 0.92 + 0.08, falling) * u_opacity;
    alpha *= 1.0 - smoothstep(0.75, 1.0, length(xz - u_center.xz) / (0.5 * u_span));
    if (alpha < 0.002) {
        hide();
        return;
    }

    // It lands on the highest thing there. Near an edge the map cannot say which side it fell, so none lands.
    float texel = COVER_TEXEL;
    float top = coverAt(xz);
    float spread = max(abs(coverAt(xz + vec2(texel, 0.0)) - top), abs(coverAt(xz + vec2(0.0, texel)) - top));
    spread = max(spread, max(abs(coverAt(xz - vec2(texel, 0.0)) - top), abs(coverAt(xz - vec2(0.0, texel)) - top)));
    if (top < -1e4 || spread > 0.05) {
        hide();
        return;
    }

    vec3 at = vec3(xz.x, top, xz.y);
    vec3 toEye = cameraPosition - at;
    float distance = length(toEye);
    alpha *= smoothstep(u_near.x, u_near.y, distance);
    float fog = exp(-fogDensity * fogDensity * distance * distance);
    v_color = particleLight(at + vec3(0.0, 0.05, 0.0)) * u_color * fog;

    float size = u_size * (0.7 + 0.6 * a_random.y);
    float radius = u_dropletRadius * size / u_size;
    float drawnRadius = max(radius, distance * u_pixelAngle * 0.7);
    // A droplet smaller than a pixel is drawn a pixel wide, the light it catches spread over that.
    alpha *= (radius * radius) / (drawnRadius * drawnRadius);
    float quad = max(size, drawnRadius * 8.0);
    v_droplet = drawnRadius / (0.5 * quad);
    v_alpha = alpha;
    vec4 view = viewMatrix * vec4(at, 1.0);
    // Seen from above, the crown rises towards the eye, so less of its height shows.
    v_upright = length((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy);
    v_corner = position.xy * 2.0;
    view.xy += position.xy * quad;
    gl_Position = projectionMatrix * view;
}
