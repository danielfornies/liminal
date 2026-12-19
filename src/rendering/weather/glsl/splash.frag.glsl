// The crown of a raindrop's burst: a few droplets thrown out and up from where it landed, arcing back down,
// over a sheet of spray that flashes at the first moment. The quad is centred on the landing spot.

#define SPLASH_DROPLETS 6

varying vec2 v_corner;
varying vec3 v_color;
varying float v_alpha;
varying float v_age;
varying float v_seed;
varying float v_droplet;
varying float v_upright;

void main() {
    float age = v_age;
    float glints = 0.0;
    for (int index = 0; index < SPLASH_DROPLETS; index++) {
        float i = float(index);
        float h = fract(v_seed * (7.13 + i * 3.71) + i * 0.618);
        // Thrown out to either side, the steepest straight up; each its own speed.
        float outward = (i / float(SPLASH_DROPLETS - 1) * 2.0 - 1.0) * (0.55 + 0.45 * h);
        float rise = (1.0 - 0.6 * abs(outward)) * (1.5 + 0.8 * fract(h * 5.3));
        vec2 droplet = vec2(outward * 0.9 * age, (rise * age - 2.4 * age * age) * v_upright);
        if (droplet.y < 0.0) continue;

        vec2 offset = v_corner - droplet;
        float radius = v_droplet * (1.0 - 0.4 * age);
        glints += exp(-dot(offset, offset) / (radius * radius));
    }
    // The sheet of spray, low and wide, gone almost as soon as it shows.
    float sheet = exp(-pow(v_corner.x / (0.15 + 0.6 * age), 2.0) - pow((v_corner.y - 0.05 * v_upright) / (v_droplet * 1.2), 2.0));
    glints += sheet * 0.5 * (1.0 - smoothstep(0.0, 0.25, age));
    float alpha = v_alpha * glints * (1.0 - age) * (1.0 - age);
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(v_color, alpha);
}
