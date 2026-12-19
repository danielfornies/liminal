// Water on surfaces: rain soaking what it reaches, puddles, rings where raindrops land, water running
// down what stands upright, and beads of condensation on warm, wet tile.

vec3 wetHash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yzz) * p.zyx);
}

// Smooth noise from 0 to 1, for where condensation gathers thicker and thinner.
float wetNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wetHash(i).x, wetHash(i + vec2(1.0, 0.0)).x, f.x), mix(wetHash(i + vec2(0.0, 1.0)).x, wetHash(i + vec2(1.0, 1.0)).x, f.x), f.y);
}

// Rings spreading where raindrops land on a level surface at `position` (world x, z): the slope they give
// it. `rain` from 0 to 1 is how many cells catch a drop. Each ring stays inside its cell, so one cell is
// read per layer; two layers of different sizes hide the grid.
vec2 rainRings(vec2 position, float rain) {
    vec2 slope = vec2(0.0);
    for (int layer = 0; layer < 2; layer++) {
        float cellSize = layer == 0 ? 0.29 : 0.21;
        vec2 p = position / cellSize + float(layer) * vec2(0.37, 0.71);
        vec2 cell = floor(p);
        vec3 h = wetHash(cell + float(layer) * 41.0);
        if (h.z > rain) continue;

        vec2 offset = fract(p) - 0.5 - (h.xy - 0.5) * 0.3;
        float distanceFromDrop = length(offset);
        vec2 outward = offset / max(distanceFromDrop, 1e-3);
        // A drop every second or so, at its own moment, its ring spreading and flattening as it goes.
        float age = fract(u_time / (0.8 + 0.5 * h.x) + h.y * 7.3);
        float front = distanceFromDrop - age * 0.33;
        float fade = (1.0 - age) * (1.0 - age) * smoothstep(0.07, 0.0, abs(front));
        slope += outward * cos(front * 70.0) * fade;
        // The moment it lands, the drop dents the water and throws up a bead that falls back into it.
        float landing = 1.0 - smoothstep(0.0, 0.07, age);
        slope += outward * sin(distanceFromDrop * 90.0) * exp(-distanceFromDrop * distanceFromDrop * 900.0) * landing * 2.5;
    }
    return slope;
}

// Where water stands in the hollows of the ground at `position` (world x, z) as it rains, in x from 0 to 1,
// and the damp margin round it in y. `soak` from 0 to 1 is how long it has rained: the puddles spread with it.
vec2 puddleAt(vec2 position, float soak) {
    float hollow = 0.62 * wetNoise(position * 0.43 + 3.7) + 0.38 * wetNoise(position * 1.37 + 11.3);
    float brim = 0.74 - 0.18 * soak;
    return vec2(smoothstep(brim, brim + 0.035, hollow), smoothstep(brim - 0.09, brim, hollow));
}

// Beads of condensation on a surface, `plane` metres across it: the slope they give it in xy, and how
// much of it they cover in z, read in one cell of `cellSize` metres. `amount` from 0 to 1 is how many
// cells hold a bead.
vec3 condensationBeads(vec2 plane, float cellSize, float amount) {
    vec2 p = plane / cellSize;
    vec3 h = wetHash(floor(p));
    if (h.z > amount) return vec3(0.0);

    float radius = 0.14 + 0.16 * fract(h.x * 13.7 + h.y * 7.1);
    vec2 offset = (fract(p) - 0.5 - (h.xy - 0.5) * 0.36) / radius;
    float covered = dot(offset, offset);
    if (covered >= 1.0) return vec3(0.0);
    // A bead is a lens: flat on top, steepening towards its rim.
    return vec3(offset * min(1.4 / sqrt(1.0 - covered), 4.0), 1.0);
}

// A drop now and then running down a wall, leaving a wet trail: `plane.x` along the wall and `plane.y`
// height above the floor, in metres. `share` of the lanes carry one, falling `pace` metres a second or so.
// The slope it gives the wall in xy, and how much it wets in z.
vec3 runningDrop(vec2 plane, float share, float pace) {
    float lane = 0.07;
    vec3 h = wetHash(vec2(floor(plane.x / lane), 91.0));
    if (h.z > share) return vec3(0.0);

    float span = 2.6 + 2.2 * h.y;
    float head = span - mod(u_time * pace * (0.6 + 1.0 * h.x) + h.y * 11.0, span);
    float across = (fract(plane.x / lane) - 0.5) * lane - 0.008 * sin(plane.y * 8.0 + h.x * 20.0);
    float above = plane.y - head;
    vec2 drop = vec2(across / 0.004, above / 0.006);
    float covered = dot(drop, drop);
    if (covered < 1.0) return vec3(drop * min(1.4 / sqrt(1.0 - covered), 4.0), 1.0);

    float trail = smoothstep(0.0022, 0.0006, abs(across)) * (1.0 - smoothstep(0.0, 0.45, above)) * step(0.0, above);
    return vec3(-sign(across) * trail * 0.6, 0.0, trail);
}
