import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { WeatherTraits } from '../../types/weather';

/**
 * The banks the haze lies in when the weather makes it patchy: noise cells this many metres across, repeating
 * after `cells` of them, so the drift of the air can wrap without a seam.
 */
export const hazeBankConfig = { meters: 28, cells: 256 } as const;

/** Metres the air can drift before it wraps round to where its banks repeat. */
export const hazeBankPeriod = hazeBankConfig.meters * hazeBankConfig.cells;

/**
 * GLSL: the weather laid over the air (see `WeatherTraits`), as far as each place is open to the sky.
 * `weatheredAir` takes a layer of the atmosphere map, `weatheredSky` a layer of the sky's soft copy.
 */
export const weatherAirGlsl = `
uniform vec4 u_weatherAir;
uniform vec4 u_weatherHaze;
uniform vec4 u_weatherWind;
uniform vec4 u_weatherFlash;
uniform float u_weatherGlow;

#define LIGHTNING_COLOR vec3(0.75, 0.82, 1.0)

float hazeBankHash(vec2 cell) {
    cell = mod(cell, ${hazeBankConfig.cells.toFixed(1)});
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

// How thick the haze lies at \`position\`, from 0 in a thin gap to 1 in a bank, drifting on the wind.
float hazeBank(vec2 position) {
    vec2 p = (position - u_weatherWind.zw) / ${hazeBankConfig.meters.toFixed(1)};
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hazeBankHash(cell);
    float b = hazeBankHash(cell + vec2(1.0, 0.0));
    float c = hazeBankHash(cell + vec2(0.0, 1.0));
    float d = hazeBankHash(cell + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// The haze's density under the weather: thicker or thinner, never thinner than its floor, and in banks.
float weatheredHaze(float density, vec2 position) {
    float thick = max(density * u_weatherAir.z, u_weatherAir.w);
    return thick * (1.0 + u_weatherWind.y * (2.0 * hazeBank(position) - 1.0));
}

// A layer of the air at \`position\` (see \`channels\` in atmosphereBlend.ts), \`open\` to the sky as far as
// that says: the fill and the sun dimmed under cloud, lightning flashing, the haze thickened, tinted and lit
// as mist by the sky's \`fill\` there.
vec4 weatheredAir(vec4 air, float layer, float open, vec2 position, vec3 fill) {
    if (open <= 0.0) return air;
    vec3 flash = LIGHTNING_COLOR * u_weatherFlash.w * u_weatherFlash.z * open;
    if (layer == 0.0) return vec4(air.rgb * mix(1.0, u_weatherAir.x, open) + flash, air.a);
    if (layer == 1.0) return vec4(air.rgb * mix(1.0, u_weatherAir.x, open) + flash * 0.4, air.a);
    if (layer == 2.0) return vec4(air.rgb * mix(1.0, u_weatherAir.y, open), air.a);
    if (layer == 3.0)
        return vec4(
            mix(air.rgb, max(air.rgb, fill * 0.9), u_weatherGlow * open) * mix(vec3(1.0), u_weatherHaze.rgb, open) + flash * 0.3,
            mix(air.a, weatheredHaze(air.a, position), open)
        );
    return air;
}

// A layer of the sky's soft copy (see \`skyChannels\` in AtmosphereMap.ts) under the weather: 0 haze, 1 zenith
// and stars, 2 sun and cloud cover.
vec4 weatheredSky(vec4 air, float layer, vec2 position) {
    if (layer == 0.0)
        return vec4(air.rgb * u_weatherHaze.rgb * mix(1.0, u_weatherAir.x, 0.5) * (1.0 + u_weatherGlow), weatheredHaze(air.a, position));
    float cover = clamp(u_weatherHaze.a, 0.0, 1.0);
    if (layer == 1.0) return vec4(air.rgb * u_weatherAir.x * u_weatherHaze.rgb, air.a * (1.0 - cover));
    if (layer == 2.0) return vec4(air.rgb * u_weatherAir.y, clamp(air.a + u_weatherHaze.a, 0.0, 1.0));
    return air;
}

// Lightning seen in the sky along \`direction\`: overhead the whole deck lights up, from far off only the
// horizon towards the strike.
vec3 lightningInSky(vec3 direction) {
    float toward = max(dot(normalize(direction.xz + 1e-4), u_weatherFlash.xy), 0.0);
    float horizon = 1.0 - smoothstep(-0.05, 0.35, direction.y);
    float far = pow(toward, 3.0) * horizon * 0.6;
    return LIGHTNING_COLOR * u_weatherFlash.w * mix(far, 1.0, u_weatherFlash.z);
}
`;

/** Where the air has drifted on the wind, in metres, and the lightning now: what the weather tells the shaders. */
export type WeatherAirState = {
    traits: WeatherTraits;
    drift: [number, number];
    /** The unit vector `[x, z]` towards the last strike, how near it is from 0 to 1, and how bright it flashes now. */
    flash: { toward: [number, number]; near: number; brightness: number };
};

/** Hands the weather to every shader that reads the air. */
export const showWeatherAir = (shared: SharedUniforms, { traits, drift, flash }: WeatherAirState): void => {
    shared.u_weatherAir.value.set(traits.fill, traits.sun, traits.haze, traits.hazeFloor);
    shared.u_weatherHaze.value.set(...traits.hazeTint, traits.clouds);
    shared.u_weatherWind.value.set(traits.gustiness, traits.banks * 0.85, drift[0], drift[1]);
    shared.u_weatherFlash.value.set(flash.toward[0], flash.toward[1], flash.near, flash.brightness);
    shared.u_weatherGlow.value = traits.hazeGlow;
};

/**
 * How the eye copes with the weather: how much of the light it reads from the fill, the rest from the sun,
 * and how far it opens to make up what the weather takes, as a power of the light lost (0 not at all, 1 all).
 */
export const weatherEyeConfig = { fromFill: 0.25, opens: 0.35, widest: 1.8 } as const;

/** How much wider the eye opens under the weather, in a place `open` to the sky as far as that says. */
export const weatherExposure = (open: number, traits: WeatherTraits): number => {
    const { fromFill, opens, widest } = weatherEyeConfig;
    const kept = fromFill * traits.fill + (1 - fromFill) * traits.sun;
    return 1 + (Math.min(widest, (1 / Math.max(kept, 0.05)) ** opens) - 1) * open;
};

/** The haze's density per metre under the weather, in a place `open` to the sky as far as that says, without its banks. */
export const weatheredHazeDensity = (density: number, open: number, traits: WeatherTraits): number =>
    density + (Math.max(density * traits.haze, traits.hazeFloor) - density) * open;
