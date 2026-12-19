uniform sampler2D tDiffuse;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec3 u_tint;
// The place's colour for its shadows and middle tones, fading out towards white.
uniform vec3 u_shade;
uniform float u_grainIntensity;
uniform float u_vignetteIntensity;
// From 0 to 1: the dark closing in from the edges and the colour draining, in an uneasy moment.
uniform float u_dread;
uniform float u_aberrationIntensity;
uniform float u_underwaterIntensity;
uniform float u_heat;
uniform sampler2D tDepth;
uniform float u_cameraNear;
uniform float u_cameraFar;
// The far part of the view, blurred: see `DistanceBlurPass`.
uniform sampler2D tDistance;
uniform float u_distanceStart;
uniform float u_distanceEnd;
uniform float u_distanceStrength;
uniform float u_softness;
uniform float u_glow;
uniform float u_fade;
uniform float u_levels;
uniform float u_chromaBleed;
varying vec2 v_uv;

float hash(vec2 position) {
    vec3 p = fract(vec3(position.xyx) * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
}

float bayer2(vec2 cell) {
    cell = floor(cell);
    return fract(cell.x / 2.0 + cell.y * cell.y * 0.75);
}

// A 4×4 ordered dither threshold in [0, 1), the pattern of old consoles' 15-bit colour.
float bayer(vec2 cell) {
    return bayer2(cell * 0.5) * 0.25 + bayer2(cell);
}

// Metres from the eye to what the view shows at `uv`.
float viewDistanceAt(vec2 uv) {
    float depth = texture2D(tDepth, uv).r;
    return u_cameraNear * u_cameraFar / (u_cameraFar - depth * (u_cameraFar - u_cameraNear));
}

vec3 sampleAberrated(vec2 uv, vec2 aberration) {
    return vec3(
        texture2D(tDiffuse, uv - aberration).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv + aberration).b
    );
}

void main() {
    // How big one pixel of the picture's texture is: the dither and grain keep the size they have on a
    // screen about 540 pixels high, so they read as texture on any display.
    float texel = max(1.0, floor(u_resolution.y / 540.0 + 0.5));
    vec2 uv = v_uv;
    uv += vec2(sin(uv.y * 22.0 + u_time * 2.0), cos(uv.x * 18.0 + u_time * 1.7)) * 0.004 * u_underwaterIntensity;
    // Heat rising off hot ground: far things, and the sky low over them, waver in fine ripples running
    // upwards, while what is near the eye stays still.
    if (u_heat > 0.001) {
        float far = smoothstep(7.0, 38.0, viewDistanceAt(v_uv));
        vec2 ripple = vec2(uv.x * u_resolution.x / u_resolution.y, uv.y) * vec2(31.0, 47.0);
        float rising = ripple.y - u_time * 4.1;
        vec2 waver = vec2(
            sin(rising + 1.7 * sin(ripple.x * 0.61 + u_time * 0.9)),
            0.6 * sin(rising * 1.31 + ripple.x * 0.37 + 2.0)
        );
        uv += waver * u_heat * far * (2.2 / u_resolution.y);
    }
    vec2 fromCenter = uv - 0.5;
    float radiusSquared = dot(fromCenter, fromCenter);
    // Colour fringes, faint near the middle and growing towards the edges, as from a cheap lens.
    vec2 aberration = fromCenter * (0.3 + radiusSquared) * u_aberrationIntensity;
    vec3 sharp = sampleAberrated(uv, aberration);

    // Soft focus: a ring of taps around the pixel, wider towards the edges of the picture, as through an
    // old lens with petroleum jelly at its rim.
    vec2 pixel = 1.0 / u_resolution;
    float reach = (2.0 + radiusSquared * 14.0) * texel;
    float spin = hash(floor(gl_FragCoord.xy / texel)) * 6.2832;
    vec3 blur = vec3(0.0);
    for (int i = 0; i < 8; i++) {
        float angle = spin + float(i) * 2.3999;
        float distance = reach * sqrt((float(i) + 0.5) / 8.0);
        blur += texture2D(tDiffuse, uv + vec2(cos(angle), sin(angle)) * distance * pixel).rgb;
    }
    blur /= 8.0;
    float edge = smoothstep(0.03, 0.3, radiusSquared);
    vec3 color = mix(sharp, blur, u_softness * (0.12 + 0.88 * edge));

    // Colour carried a little softer than brightness, as on tape: the blur's chroma under the sharp luma.
    const vec3 lumaWeights = vec3(0.299, 0.587, 0.114);
    vec3 softChroma = blur - dot(blur, lumaWeights);
    vec3 sharpChroma = color - dot(color, lumaWeights);
    color += (softChroma - sharpChroma) * u_chromaBleed;

    // The distance melts into a soft haze: far things blur, the further the more, into the far things
    // round them. The sky stays sharp.
    vec4 distant = texture2D(tDistance, uv);
    if (texture2D(tDepth, uv).r < 1.0 && distant.a > 1e-3) {
        float melt = smoothstep(u_distanceStart, u_distanceEnd, viewDistanceAt(uv)) * u_distanceStrength;
        color = mix(color, distant.rgb / distant.a, melt);
    }

    // Glow: the light parts of the blur screened over the picture, so bright things bleed into the air
    // around them in a warm halo.
    vec3 bright = max(blur - 0.45, 0.0) / 0.55;
    vec3 halo = bright * bright * vec3(1.0, 0.86, 0.74) * u_glow;
    color = 1.0 - (1.0 - color) * (1.0 - halo);

    color *= u_tint;
    color *= mix(u_shade, vec3(1.0), smoothstep(0.1, 0.9, dot(color, lumaWeights)));
    color = mix(color, color * vec3(0.35, 0.75, 0.85) + vec3(0.0, 0.05, 0.07), u_underwaterIntensity);
    float vignette = smoothstep(0.9 - 0.3 * u_dread, 0.25 - 0.15 * u_dread, length(fromCenter * vec2(1.0, 0.85)));
    color *= mix(1.0, vignette, min(1.0, u_vignetteIntensity + 0.4 * u_dread));
    color = mix(color, vec3(dot(color, lumaWeights)), 0.45 * u_dread);

    // A faded print: blacks lifted to a soft violet-grey, highlights rolled off short of white, and the
    // colour drained a little.
    float luma = dot(color, lumaWeights);
    color = mix(vec3(luma), color, 1.0 - 0.12 * u_fade);
    color = mix(vec3(0.06, 0.052, 0.07) * u_fade, vec3(1.0 - 0.06 * u_fade, 0.975 - 0.04 * u_fade, 0.93 - 0.03 * u_fade), color);

    // Grain, coarse and stepped at twelve frames a second like film, strongest in the middle tones.
    vec2 grainCell = floor(gl_FragCoord.xy / texel);
    float frame = floor(u_time * 12.0);
    float grain = hash(grainCell + frame * vec2(37.0, 17.0)) + hash(grainCell * 1.7 + frame * vec2(11.0, 53.0)) - 1.0;
    color += grain * u_grainIntensity * (0.3 + 2.2 * luma * (1.0 - luma));

    // Posterised to a few levels a channel through an ordered dither, so gradients break into a fine
    // cross-hatch instead of bands.
    if (u_levels > 0.0) {
        float threshold = bayer(gl_FragCoord.xy / texel) - 0.5;
        color = floor(color * u_levels + 0.5 + threshold) / u_levels;
    }
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
