/**
 * The weather over time, the same everywhere: which way the wind blows, how it gusts, and how hard it
 * rains. Places take what reaches them of it (`Weather` in `types/zones.ts`). Each spell of weather
 * (`world/WeatherSpells.ts`) turns the heading by its `veer` and makes the gusts swing by its `gustiness`. Gusts sweep across the
 * ground as fronts, so a gust is seen stirring the trees ahead before it arrives, and is heard as it
 * reaches the player. The shaders and the sound read the same curves: {@link gustGlsl} is written from
 * the numbers below.
 */
export const windConfig = {
    /** Where the wind blows towards, in radians from +x towards +z, and how it veers over minutes. */
    heading: 0.65,
    veer: [
        { hertz: 0.0027, amplitude: 0.4, phase: 0 },
        { hertz: 0.0081, amplitude: 0.15, phase: 1 },
    ],
    /** Metres a second a gust front sweeps across the ground. */
    gustSpeed: 9,
    /** The wind's speed in metres a second, in a lull and at the height of a gust, where all of it reaches. */
    calm: 0.8,
    gusting: 5.5,
} as const;

/**
 * The gusts: a few slow waves, summed round `gustBase` and clamped, so the wind drops to lulls, builds and
 * peaks unevenly. Radians a second, phase, amplitude.
 */
const gustBase = 0.42;
const gustWaves = [
    [0.093, 0.7, 0.32],
    [0.231, 2.1, 0.24],
    [0.517, 4.0, 0.14],
    [1.31, 1.2, 0.07],
] as const;

/** Showers: rain building over minutes from a drizzle to a downpour and easing off again. */
const showerBase = 0.55;
const showerWaves = [
    [0.0123, 0.4, 0.35],
    [0.0291, 2.3, 0.25],
    [0.071, 5.1, 0.1],
] as const;
/** How hard it rains in the lightest drizzle, as a share of a downpour. */
const drizzle = 0.3;

type Waves = readonly (readonly [number, number, number])[];

const waves = (terms: Waves, t: number): number =>
    terms.reduce((sum, [frequency, phase, amplitude]) => sum + amplitude * Math.sin(frequency * t + phase), 0);

const smooth = (value: number): number => {
    const x = Math.min(1, Math.max(0, value));
    return x * x * (3 - 2 * x);
};

/**
 * How hard the wind gusts at `seconds`, from 0 in a lull to 1 at a peak, swinging between them as widely as
 * `gustiness` says, 1 as usual.
 */
export const gustAt = (seconds: number, gustiness = 1): number =>
    smooth(gustBase + gustiness * waves(gustWaves, seconds));

/** How hard it rains at `seconds`, from the lightest drizzle to 1 in a downpour. */
export const showerAt = (seconds: number): number =>
    drizzle + (1 - drizzle) * smooth(showerBase + waves(showerWaves, seconds));

/** The unit vector, `[x, z]`, the wind blows towards at `seconds`, its heading turned by `veer` radians. */
export const windDirectionAt = (seconds: number, veer = 0): [number, number] => {
    const heading =
        windConfig.heading +
        veer +
        windConfig.veer.reduce(
            (sum, { hertz, amplitude, phase }) => sum + amplitude * Math.sin(2 * Math.PI * hertz * seconds + phase),
            0,
        );
    return [Math.cos(heading), Math.sin(heading)];
};

/**
 * How hard the wind gusts at world point `[x, z]` at `seconds`, as a front sweeping along the wind has
 * brought it there: {@link gustGlsl}'s `windGustAt`.
 */
export const gustAtPoint = (seconds: number, [x, z]: [number, number], veer = 0, gustiness = 1): number => {
    const [dx, dz] = windDirectionAt(seconds, veer);
    return gustAt(seconds - (x * dx + z * dz) / windConfig.gustSpeed, gustiness);
};

/**
 * The wind's speed in metres a second where all of it reaches, before the weather's `wind`, in a gust of
 * `gust`, from 0 in a lull to 1 at a peak.
 */
export const windSpeedOf = (gust: number): number => windConfig.calm + (windConfig.gusting - windConfig.calm) * gust;

/** The wind's speed at `seconds` where all of it reaches, in metres a second, before the weather's `wind`. */
export const windSpeedAt = (seconds: number, gustiness = 1): number => windSpeedOf(gustAt(seconds, gustiness));

const glslNumber = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));

const glslWaves = (terms: Waves): string =>
    terms.map(([f, p, a]) => `${glslNumber(a)} * sin(${glslNumber(f)} * t + ${glslNumber(p)})`).join(' + ');

/**
 * GLSL: `windGust(t)`, {@link gustAt} in a shader, and `windGustAt(position)`, the gust where a front
 * sweeping along `u_weather.xy` has got to at `position` (world x, z) now. Needs `u_time`, `u_weather` and
 * `u_weatherWind`, whose `x` is the gustiness.
 */
export const gustGlsl = `
float windGust(float t) {
    float x = clamp(${glslNumber(gustBase)} + u_weatherWind.x * (${glslWaves(gustWaves)}), 0.0, 1.0);
    return x * x * (3.0 - 2.0 * x);
}

float windGustAt(vec2 position) {
    return windGust(u_time - dot(position, u_weather.xy) / ${glslNumber(windConfig.gustSpeed)});
}
`;
