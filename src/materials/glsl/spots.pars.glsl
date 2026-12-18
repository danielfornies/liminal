// Matches `spotCount` in sharedUniforms.ts. Four vectors a spot, packed by `SpotLights`: the third holds
// its colour times its strength, and its kind in w (0 shaft, 1 cone, 2 pool, 3 fan, below 0 off).
#define SPOT_COUNT 16
uniform vec4 u_spots[SPOT_COUNT * 4];
uniform sampler2D u_lightOcclusion;

// How much of a spot's light, leaving `from`, reaches the surface at `position` (facing `normal`) past the
// walls between them: 1 in the open, 0 behind a wall, read top-down from the map of walls around the
// player (see `occlusionConfig`). Its walls stand on the floor under the surface, so light that passes
// above them, on an upper storey, is not stopped. The first `margin` metres from the light and the last
// 0.3 m to the surface are not read, so lamps against a wall still shine and a wall lit face on is lit.
// At most `maxSteps` (up to 40) reads along the way, a little over every 0.18 m.
float spotReach(vec3 from, vec3 position, vec3 normal, float margin, float maxSteps) {
    vec3 to = position + normal * 0.2;
    float level = lightFieldLevel(to.xz);
    float low = 1.0 - smoothstep(level + 2.2, level + 3.4, min(from.y, to.y));
    if (low <= 0.0) return 1.0;

    vec2 delta = to.xz - from.xz;
    float range = length(delta);
    float span = range - margin - 0.3;
    if (span <= 0.0) return 1.0;

    vec2 direction = delta / range;
    vec2 start = from.xz + direction * margin;
    float steps = clamp(ceil(span / 0.18), 1.0, min(maxSteps, 40.0));
    vec2 stride = direction * (span / steps);
    float blocked = 0.0;
    for (int index = 0; index <= 40; index++) {
        if (float(index) > steps || blocked > 0.6) break;
        blocked = max(blocked, textureLod(u_lightOcclusion, (start + stride * float(index)) / u_lightFieldSpan.x, 0.0).r);
    }
    return 1.0 - low * smoothstep(0.2, 0.6, blocked);
}

// How much of the light around a fan's blades take away where they cross its beam: in a lit room the
// rest of the light still turns with them, so their shadows read there too, not only in the dark.
#define FAN_SHADOW 0.62

// A lamp `axis.w` behind a fan of radius `center.w` at `center.xyz`, shining along `axis.xyz` for
// `extra.x` metres through blades turned by `extra.y`. Their shadows sharp near it, blurring further off.
// Returns the light; `shade` is multiplied by what the blades leave of the rest of the light.
float spotFan(vec4 center, vec4 axis, vec4 extra, vec3 position, vec3 normal, inout float shade) {
    vec3 offset = position - (center.xyz - axis.xyz * axis.w);
    float along = dot(offset, axis.xyz);
    if (along <= axis.w + 0.02) return 0.0;

    float rangeSquared = dot(offset, offset);
    float reach = extra.x + axis.w;
    if (rangeSquared > reach * reach) return 0.0;

    // Where the ray from the lamp crossed the fan, from its middle.
    vec3 crossing = offset * (axis.w / along) - axis.xyz * axis.w;
    float radius = length(crossing) / center.w;
    if (radius >= 1.0) return 0.0;

    vec3 tangent = normalize(abs(axis.y) > 0.9 ? cross(axis.xyz, vec3(1.0, 0.0, 0.0)) : cross(axis.xyz, vec3(0.0, 1.0, 0.0)));
    vec3 bitangent = cross(axis.xyz, tangent);
    float angle = atan(dot(crossing, bitangent), dot(crossing, tangent)) + extra.y;
    float beyond = sqrt(rangeSquared) - axis.w;
    float open = mix(fanOpening(radius, angle), 0.45, 0.35 * smoothstep(3.0, extra.x * 1.2, beyond));
    float facing = max(dot(normal, -offset * inversesqrt(rangeSquared)), 0.0);
    float window = 1.0 - rangeSquared / (reach * reach);
    float reached = spotReach(center.xyz + axis.xyz * 0.25, position, normal, 0.1, 40.0);

    float edge = 1.0 - smoothstep(0.86, 1.0, radius);
    shade *= 1.0 - FAN_SHADOW * (1.0 - open) * edge * smoothstep(0.0, 0.2, facing) * window * reached;
    return open * facing * window * window / (rangeSquared + 0.5) * reached;
}

// Daylight through an opening `rect` (x0, z0, x1, z1) at height `heights.x`, falling to `heights.y` and
// sliding by `heights.zw` for every metre it falls. `glazing` is the panes across and along, and the height
// of the bars between them. The patch is sharp near the opening and blurs the further the light falls.
float spotShaft(vec4 rect, vec4 heights, vec4 glazing, vec3 position, vec3 normal) {
    float top = heights.x;
    // It carries on below the floor into pools, though not as far as the storey beneath.
    if (position.y > top + 0.05 || position.y < heights.y - 3.0) return 0.0;

    vec2 shear = heights.zw;
    float facing = dot(normal, normalize(vec3(-shear.x, 1.0, -shear.y)));
    if (facing <= 0.0) return 0.0;

    float fall = top - position.y;
    vec2 through = position.xz - shear * fall;
    float blur = 0.02 + 0.012 * fall;
    vec2 inside = smoothstep(rect.xy - blur, rect.xy + blur, through) *
        (1.0 - smoothstep(rect.zw - blur, rect.zw + blur, through));
    float lit = inside.x * inside.y;
    if (lit <= 0.0) return 0.0;

    // The bars' shadows: distance in metres from the nearest bar, past the bars' height above this point.
    vec2 pane = (rect.zw - rect.xy) / glazing.xy;
    vec2 barThrough = position.xz - shear * (glazing.z - position.y);
    vec2 offBar = abs(fract((barThrough - rect.xy) / pane + 0.5) - 0.5) * pane;
    float barBlur = 0.01 + 0.01 * max(glazing.z - position.y, 0.0);
    vec2 clear = smoothstep(vec2(0.035 - barBlur), vec2(0.035 + barBlur), offBar);
    clear = mix(vec2(1.0), clear, step(vec2(1.5), glazing.xy));
    float shaded = lit * clear.x * clear.y * facing;
    if (shaded <= 0.0) return 0.0;

    return shaded * spotReach(vec3(through.x, top, through.y), position, normal, 0.35, 40.0);
}

// A hooded lamp at `apex.xyz` shining down to `apex.w`: full inside the cone whose slope is `shape.y`,
// soft out to `shape.x`, and gone past `shape.z` metres.
float spotCone(vec4 apex, vec4 shape, vec3 position, vec3 normal) {
    vec3 offset = position - apex.xyz;
    float down = -offset.y;
    if (down < 0.05 || position.y < apex.w - 0.3) return 0.0;

    float rangeSquared = dot(offset, offset);
    float reachSquared = shape.z * shape.z;
    if (rangeSquared > reachSquared) return 0.0;

    float slope = length(offset.xz) / down;
    float cone = 1.0 - smoothstep(shape.y, shape.x, slope);
    float facing = max(dot(normal, -offset * inversesqrt(rangeSquared)), 0.0);
    float window = 1.0 - rangeSquared / reachSquared;
    float lit = cone * facing * window * window / (rangeSquared + 0.3);
    if (lit <= 0.0) return 0.0;

    return lit * spotReach(apex.xyz, position, normal, 0.2, 40.0);
}

// The lamps along one wall of a pool, one every 3 m from `start` along `along`, shining towards `inward`.
// Water swallows red first, then green, so far light turns blue-green and fades.
vec3 poolWallLamps(vec3 start, vec3 along, float wallLength, vec3 inward, vec3 position, vec3 normal) {
    float count = floor(wallLength / 3.0);
    vec3 sum = vec3(0.0);
    for (int index = 1; index <= 8; index++) {
        if (float(index) > count) break;

        vec3 lamp = start + along * (wallLength * float(index) / (count + 1.0));
        vec3 offset = position - lamp;
        float rangeSquared = dot(offset, offset) + 0.02;
        float range = sqrt(rangeSquared);
        vec3 direction = offset / range;
        float beam = smoothstep(-0.2, 0.6, dot(direction, inward));
        float facing = max(dot(normal, -direction), 0.0);
        float halo = 0.5 * exp(-range * 5.0);
        sum += exp(-range * vec3(0.4, 0.11, 0.07)) * (beam * facing / rangeSquared + halo);
    }
    return sum;
}

// A pool `rect` under water at `heights.x` with lamps at `heights.y`, faded to `heights.z` far off. Under the water: the lamps' light on
// the basin. Above it: the light the water throws up onto ceilings and walls, the lamps' and the room's,
// rippling as the surface moves, sharp close to the water and blurring further off.
vec3 spotPool(vec4 rect, vec4 heights, vec3 lamps, vec3 position, vec3 normal) {
    float water = heights.x;
    vec2 size = rect.zw - rect.xy;
    vec2 nearest = clamp(position.xz, rect.xy, rect.zw);
    if (position.y < water) {
        if (length(position.xz - nearest) > 0.05 || dot(lamps, lamps) == 0.0) return vec3(0.0);

        float height = heights.y;
        vec3 sum = poolWallLamps(vec3(rect.x, height, rect.y), vec3(1.0, 0.0, 0.0), size.x, vec3(0.0, 0.0, 1.0), position, normal);
        sum += poolWallLamps(vec3(rect.x, height, rect.w), vec3(1.0, 0.0, 0.0), size.x, vec3(0.0, 0.0, -1.0), position, normal);
        sum += poolWallLamps(vec3(rect.x, height, rect.y), vec3(0.0, 0.0, 1.0), size.y, vec3(1.0, 0.0, 0.0), position, normal);
        sum += poolWallLamps(vec3(rect.z, height, rect.y), vec3(0.0, 0.0, 1.0), size.y, vec3(-1.0, 0.0, 0.0), position, normal);
        return lamps * sum;
    }

    vec3 toWater = vec3(nearest.x, water, nearest.y) - position;
    float range = length(toWater) + 1e-3;
    if (range > 14.0) return vec3(0.0);

    float facing = max(dot(normal, toWater / range), 0.0);
    if (facing <= 0.0) return vec3(0.0);

    // The water throws its light only into its own room, never through a wall.
    facing *= spotReach(vec3(nearest.x, water, nearest.y), position, normal, 0.2, 40.0);
    if (facing <= 0.0) return vec3(0.0);

    // The water glows like a panel: its lamps' light spread over its area, and the room's light given back.
    // A surface sees that panel through its view factor, area / (area + pi range^2) for a disc, so a big pool
    // lights the ceiling over it no brighter than a small one does, and the light falls away with height.
    float lampCount = 2.0 * (floor(size.x / 3.0) + floor(size.y / 3.0));
    float area = size.x * size.y;
    float view = area / (area + 3.1416 * range * range);
    vec3 roomLight = sampleLightField(vec3(nearest.x, water + 0.5, nearest.y)).rgb;
    vec3 incoming = (lamps * lampCount * 8.0 / area + roomLight * 0.3 * heights.z) * view;
    // On a wall the network stretches with height, as it does where light strikes it at a slant.
    vec2 at = (position.xz + vec2(0.0, position.y * 0.6) * (1.0 - abs(normal.y))) * 0.3;
    float caustic = causticPattern(at, u_time * 0.35) + causticPattern(at * 0.7 + 0.31, u_time * 0.28 + 2.0);
    float sharpness = 1.0 - smoothstep(4.0, 18.0, range);
    // The network carries on average as much light as the blur far off; its brightest threads about twice that.
    float shimmer = mix(0.7, 0.25 + 1.4 * caustic, sharpness);
    float fade = 1.0 - smoothstep(9.0, 14.0, range);
    return incoming * shimmer * facing * fade;
}
