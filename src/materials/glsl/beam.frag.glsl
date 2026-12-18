#include <common>
#include <fog_pars_fragment>

uniform vec3 u_color;
uniform float u_daylightFactor;
uniform float u_daylight;
uniform float u_time;
// The beam is a box from u_boxMin to u_boxMax once sheared upright: each metre below the top slides
// it by u_shear, along the sun's slant.
uniform vec3 u_boxMin;
uniform vec3 u_boxMax;
uniform vec2 u_shear;
varying vec3 v_worldPosition;

const int STEPS = 10;

vec3 toBox(vec3 point) {
    float descent = u_boxMax.y - point.y;
    return vec3(point.x - u_shear.x * descent, point.y, point.z - u_shear.y * descent);
}

vec3 toBoxDirection(vec3 direction) {
    return vec3(direction.x + u_shear.x * direction.y, direction.y, direction.z + u_shear.y * direction.y);
}

float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}

// Cheap 3D value noise for drifting dust in the beam.
float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
        f.z
    );
}

// Soft across the beam: full in the middle, fading to nothing at its sides.
float across(float value, float low, float high) {
    float soft = (high - low) * 0.32;
    return smoothstep(low, low + soft, value) * smoothstep(high, high - soft, value);
}

float density(vec3 boxPoint, vec3 worldPoint) {
    float height = (boxPoint.y - u_boxMin.y) / (u_boxMax.y - u_boxMin.y);
    float along = smoothstep(0.0, 0.22, height) * smoothstep(1.0, 0.9, height) * mix(0.55, 1.0, height);
    float dust = 0.6 + 0.4 * noise3(worldPoint * 1.7 + vec3(0.0, u_time * 0.08, u_time * 0.05));
    return across(boxPoint.x, u_boxMin.x, u_boxMax.x) * across(boxPoint.z, u_boxMin.z, u_boxMax.z) * along * dust;
}

void main() {
    // Along the view ray, t = 0 at the eye and t = 1 at this fragment.
    vec3 ray = v_worldPosition - cameraPosition;
    vec3 origin = toBox(cameraPosition);
    vec3 direction = toBoxDirection(ray);
    vec3 safe = sign(direction) * max(abs(direction), vec3(1e-5)) + vec3(equal(direction, vec3(0.0))) * 1e-5;
    vec3 first = (u_boxMin - origin) / safe;
    vec3 second = (u_boxMax - origin) / safe;
    vec3 nearest = min(first, second);
    vec3 farthest = max(first, second);
    float enter = max(max(nearest.x, nearest.y), nearest.z);
    float leave = min(min(farthest.x, farthest.y), farthest.z);
    // Seen from outside, the face where the ray enters draws the whole beam and the far face nothing.
    bool entering = abs(enter - 1.0) < abs(leave - 1.0);
    if (!entering && enter > 0.0) discard;

    float start = max(enter, 0.0);
    if (leave <= start) discard;

    float rayLength = length(ray);
    float stepSize = (leave - start) / float(STEPS);
    float jitter = hash13(gl_FragCoord.xyy + u_time);
    float total = 0.0;
    for (int index = 0; index < STEPS; index++) {
        float t = start + (float(index) + jitter) * stepSize;
        float nearFade = smoothstep(0.3, 1.8, t * rayLength);
        total += density(origin + direction * t, cameraPosition + ray * t) * nearFade;
    }
    // Light scattered towards the eye builds up along the path but saturates, so a wide beam is no wall.
    float depth = total / float(STEPS) * (leave - start) * rayLength;
    float amount = (1.0 - exp(-depth * 0.35)) * 1.8;
    float daylight = mix(1.0, u_daylight, u_daylightFactor);
    vec3 color = u_color * amount * daylight;
    #ifdef FOG_EXP2
        float fogDistance = (start + leave) * 0.5 * rayLength;
        color *= exp(-fogDensity * fogDensity * fogDistance * fogDistance);
    #endif
    gl_FragColor = vec4(color, 1.0);
}
