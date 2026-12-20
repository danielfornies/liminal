import { dot, float, sin, smoothstep } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
/**
 * The weather over time, the same everywhere: which way the wind blows, how it gusts, and how hard it
 * rains. Places take what reaches them of it (`Weather` in `types/zones.ts`). Each spell of weather
 * (`world/WeatherSpells.ts`) turns the heading by its `veer` and makes the gusts swing by its `gustiness`. Gusts sweep across the
 * ground as fronts, so a gust is seen stirring the trees ahead before it arrives, and is heard as it
 * reaches the player. The shaders and the sound read the same curves: {@link windGust} is built from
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
 * brought it there, as {@link windGustAt} gives it in a shader.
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

/**
 * TSL: {@link gustAt} in a shader, the gust at time `t`, swinging as widely as `gustiness` says.
 */
export const windGust = (t: Node<'float'>, gustiness: Node<'float'>): Node<'float'> => {
    const swing = gustWaves.reduce<Node<'float'>>(
        (sum, [frequency, phase, amplitude]) => sum.add(sin(t.mul(frequency).add(phase)).mul(amplitude)),
        float(0),
    );
    return smoothstep(0, 1, swing.mul(gustiness).add(gustBase));
};

/**
 * TSL: the gust where a front sweeping along the wind (`u_weather.xy`) has got to at `position` (world x, z)
 * now, as {@link gustAtPoint} gives it, as widely as the weather's gustiness (`u_weatherWind.x`) swings it.
 */
export const windGustAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    windGust(shared.u_time.sub(dot(position, shared.u_weather.xy).div(windConfig.gustSpeed)), shared.u_weatherWind.x);
