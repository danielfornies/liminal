uniform float u_skyDistance;
uniform highp sampler2DArray u_skyAir;
uniform vec3 u_sunDirection;
// How far the clouds have drifted along x and z, and how far they have churned: see `cloudConfig`.
uniform vec3 u_cloudDrift;
varying vec3 v_direction;

// Height of the cloud deck in metres: where a ray upward meets the sky of the place beneath it.
#define CLOUD_DECK 70.0
#define SKY_HAZE_STEPS 6

// The sky's soft copy of the air (see `skyChannels` in AtmosphereMap.ts): 0 haze colour and density,
// 1 zenith and stars, 2 sun (or moon) and cloud cover, each under the weather (`weatherAir.ts`).
vec4 skyAir(vec2 position, float layer) {
    vec2 coordinates = (position - u_atmosphereWindow.xy) / u_atmosphereWindow.z;
    return weatheredSky(textureLod(u_skyAir, vec3(coordinates, layer), 0.0), layer, position);
}

float skyHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float skyHash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

// Cells repeat every 256, so the hash stays exact however far the clouds have drifted.
float valueNoise(vec2 p) {
    vec2 cell = mod(floor(p), 256.0);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = skyHash(cell);
    float b = skyHash(mod(cell + vec2(1.0, 0.0), 256.0));
    float c = skyHash(mod(cell + vec2(0.0, 1.0), 256.0));
    float d = skyHash(mod(cell + vec2(1.0, 1.0), 256.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Billowing noise from 0 to 1; each octave turned so no grid shows through.
float fbm(vec2 p) {
    const mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    float sum = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
        sum += amplitude * valueNoise(p);
        p = turn * p * 2.03 + 17.1;
        amplitude *= 0.5;
    }
    return sum / 0.96875;
}

// Billowing cloud that reshapes as `churn` grows: every octave above the first slides its own way by
// `churn`, so the billows part, merge and reform rather than only sliding past.
float cloudNoise(vec2 p, float churn) {
    const mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    const mat2 veer = mat2(-0.5, 0.866, -0.866, -0.5);
    float sum = 0.5 * valueNoise(p);
    float amplitude = 0.25;
    vec2 slide = vec2(churn, 0.0);
    for (int i = 1; i < 5; i++) {
        p = turn * p * 2.03 + 17.1;
        slide = veer * slide * 2.03;
        sum += amplitude * valueNoise(p + slide);
        amplitude *= 0.5;
    }
    return sum / 0.96875;
}

// Stars as soft points, one at most in each cell of a grid around the eye.
float starField(vec3 direction) {
    vec3 scaled = direction * 260.0;
    vec3 cell = floor(scaled);
    float chance = skyHash3(cell);
    if (chance < 0.965) return 0.0;
    vec3 centre = cell + 0.5 + (vec3(skyHash3(cell + 3.1), skyHash3(cell + 7.7), skyHash3(cell + 1.9)) - 0.5) * 0.6;
    float point = smoothstep(0.32, 0.0, length(scaled - centre));
    float twinkle = 0.6 + 0.4 * sin(u_time * 2.3 + chance * 400.0);
    return point * twinkle * (0.4 + 0.6 * skyHash3(cell + 5.3));
}

// The sky over each place: its zenith overhead, its sun or moon behind drifting cloud, and towards the
// horizon its own haze, thickening into mist. Everything is read from the sky's soft copy of the air,
// so looking across borders shows one place's sky giving way gradually to the next.
void main() {
    vec3 direction = normalize(v_direction);
    float up = direction.y;
    float height = max(up, 0.0);
    vec3 sunDirection = normalize(u_sunDirection);

    // The air of the place beneath where the ray meets the cloud deck, and of the far horizon.
    float reach = min(CLOUD_DECK / max(height, 0.08), u_skyDistance);
    vec2 beneath = cameraPosition.xz + direction.xz * reach;
    vec4 zenith = skyAir(beneath, 1.0);
    vec4 sunAndClouds = skyAir(beneath, 2.0);
    vec4 haze = skyAir(cameraPosition.xz + direction.xz * u_skyDistance * 0.5, 0.0);
    float cover = clamp(sunAndClouds.a, 0.0, 1.0);
    // How clear the air is: in thin haze, as over the desert, it hugs the ground and the sky overhead is blue.
    float clearness = 1.0 - smoothstep(0.012, 0.03, haze.a);

    // The sun's colour and how strongly it shines, tamed so a desert noon and a moonlit street both read.
    float sunPower = max(max(sunAndClouds.r, sunAndClouds.g), sunAndClouds.b);
    vec3 sunTint = sunAndClouds.rgb / max(sunPower, 1e-4);
    float sunStrength = sunPower / (sunPower + 2.0);
    float toSun = max(dot(direction, sunDirection), 0.0);

    // Clear sky: the zenith overhead, paling into the haze towards the horizon, brightest near the sun.
    float toZenith = 1.0 - exp(-height * (3.2 + 3.0 * clearness));
    vec3 horizonColor = mix(haze.rgb, haze.rgb + zenith.rgb * 0.35, 0.5);
    vec3 sky = mix(horizonColor, zenith.rgb, toZenith);
    sky += sunTint * sunStrength * (0.12 * pow(toSun, 4.0) + 0.35 * pow(toSun, 48.0)) * (1.0 - 0.5 * cover);

    // Stars and the sun's disc, before the clouds pass in front.
    sky += vec3(0.9, 0.93, 1.0) * starField(direction) * zenith.a * 1.6 * smoothstep(0.06, 0.35, up);
    sky += sunTint * sunStrength * 5.0 * smoothstep(0.99955, 0.99985, toSun);

    // Clouds on a deck overhead, carried along by the wind and shifting a little as the eye moves beneath.
    // Their wisps run a little ahead of their bodies, and whole banks slowly swell and thin away.
    vec2 deck = direction.xz / (height + 0.1) * 1.6 + cameraPosition.xz * 0.004 - u_cloudDrift.xy;
    float churn = u_cloudDrift.z;
    float shape = cloudNoise(deck, churn);
    float detail = cloudNoise((deck - u_cloudDrift.xy * 0.15) * 2.7 + 4.3, churn * 3.0);
    float swell = valueNoise(deck * 0.35 + vec2(churn * 0.3, -churn * 0.2) + 31.7);
    float billow = shape * 0.75 + detail * 0.25 + (swell - 0.5) * 0.2;
    float threshold = mix(0.78, 0.18, cover);
    float cloud = smoothstep(threshold, threshold + 0.32, billow);
    // A heavy sky is overcast between its billows too, though its billows still show.
    cloud = mix(cloud, 1.0, cover * cover * cover * 0.35);
    cloud *= smoothstep(-0.02, 0.12, up) * smoothstep(0.0, 0.15, cover);

    // Cloud is lit by the sky around it, the haze below (a city's glow at night), the sun behind it and the
    // lightning in it: pale where it is thin, darker in its thick bellies, silver at its edges towards the sun.
    vec3 lightning = lightningInSky(direction);
    vec3 ambient = zenith.rgb * 0.55 + haze.rgb * 0.75 + lightning * 0.8;
    float thickness = smoothstep(0.35, 1.0, billow);
    vec3 lit = ambient + sunTint * sunStrength * (0.25 + 0.45 * pow(toSun, 3.0));
    vec3 cloudColor = mix(lit * 1.25, ambient * 0.45, thickness * 0.85);
    cloudColor += sunTint * sunStrength * pow(toSun, 12.0) * (1.0 - thickness) * 0.8;
    sky = mix(sky, cloudColor, cloud);

    // The haze between the eye and the sky, marched through the places the ray crosses, thinning with
    // height so the zenith shows overhead. Under a cloud deck the haze lies low, as fog does beneath
    // an overcast, so the clouds above it still show; thin haze lies lower still.
    float stepLength = u_skyDistance / float(SKY_HAZE_STEPS);
    float opticalDepth = 0.0;
    float transmittance = 1.0;
    vec3 scattered = vec3(0.0);
    for (int i = 0; i < SKY_HAZE_STEPS; i++) {
        vec3 point = cameraPosition + direction * (float(i) + 0.5) * stepLength;
        vec4 fog = skyAir(point.xz, 0.0);
        float thinning = exp(-max(point.y - 4.0, 0.0) * u_atmosphereWindow.w * (1.0 + 1.8 * cover) * (1.0 + 2.5 * clearness));
        opticalDepth += fog.a * thinning * stepLength;
        float remaining = exp(-opticalDepth * opticalDepth);
        scattered += (transmittance - remaining) * fog.rgb;
        transmittance = remaining;
    }
    sky = sky * transmittance + scattered + lightning * 0.25 * (1.0 - transmittance);

    // Mist lying along the horizon, drifting in slow banks, thicker where the air is thick.
    vec2 around = direction.xz / max(length(direction.xz), 0.2);
    float banks = fbm(around * 2.4 + vec2(up * 9.0, 0.0) + vec2(u_time * 0.01, -u_time * 0.004));
    float mistDepth = clamp(haze.a * 22.0, 0.25, 1.0);
    float mist = (1.0 - smoothstep(-0.05, 0.28 + 0.12 * mistDepth, up)) * mix(0.35, 0.9, banks) * mistDepth;
    vec3 mistColor = haze.rgb * (1.0 + 0.15 * sunStrength * pow(toSun, 2.0));
    sky = mix(sky, mistColor, clamp(mist, 0.0, 1.0));

    gl_FragColor = vec4(sky, 1.0);
}
