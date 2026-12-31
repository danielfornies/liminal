import { dot, float, sin, smoothstep, vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp, lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';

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
    const x = clamp(value, 0, 1);
    return x * x * (3 - 2 * x);
};

/**
 * How hard the wind gusts at `seconds`, from 0 in a lull to 1 at a peak, swinging between them as widely as
 * `gustiness` says, 1 as usual.
 */
export const gustAt = (seconds: number, gustiness = 1): number =>
    smooth(gustBase + gustiness * waves(gustWaves, seconds));

/** How hard it rains at `seconds`, from the lightest drizzle to 1 in a downpour. */
export const showerAt = (seconds: number): number => lerp(drizzle, 1, smooth(showerBase + waves(showerWaves, seconds)));

/** The way the wind blows towards at `seconds`, in radians from +x towards +z, its heading turned by `veer` radians. */
export const windHeadingAt = (seconds: number, veer = 0): number =>
    windConfig.heading +
    veer +
    windConfig.veer.reduce(
        (sum, { hertz, amplitude, phase }) => sum + amplitude * Math.sin(2 * Math.PI * hertz * seconds + phase),
        0,
    );

/** The unit vector, `[x, z]`, the wind blows towards at `seconds`, its heading turned by `veer` radians. */
export const windDirectionAt = (seconds: number, veer = 0): Vec2 => {
    const heading = windHeadingAt(seconds, veer);
    return [Math.cos(heading), Math.sin(heading)];
};

/**
 * What the gusts and the waves of wind over the grass turn about as the heading turns: the world point `at`, the metres
 * they had come `downwind` to it, and `across` the wind. Turned about the world's origin, kilometres off, they would race
 * past the player at every degree.
 */
export type WindPivot = { at: Vec2; downwind: number; across: number };

/** The wind as it blows now: the unit vector `[x, z]` it blows towards, and what it turns about. */
export type WindNow = { direction: Vec2; pivot: WindPivot };

/** The wind at `seconds` for someone who has gone nowhere yet, its heading turned by `veer` radians. */
export const windNowAt = (seconds: number, veer = 0): WindNow => ({
    direction: windDirectionAt(seconds, veer),
    pivot: { at: [0, 0], downwind: 0, across: 0 },
});

/** The same wind turning about `at` from now on: every gust and every wave stays where it is. */
export const pivotedAt = ({ direction: [x, z], pivot }: WindNow, at: Vec2): WindPivot => {
    const [dx, dz] = [at[0] - pivot.at[0], at[1] - pivot.at[1]];
    return { at, downwind: pivot.downwind + dx * x + dz * z, across: pivot.across - dx * z + dz * x };
};

/**
 * How hard the wind gusts at world point `[x, z]` at `seconds`, as a front sweeping along the wind has
 * brought it there, as {@link windGustAt} gives it in a shader.
 */
export const gustAtPoint = (seconds: number, point: Vec2, wind: WindNow = windNowAt(seconds), gustiness = 1): number =>
    gustAt(seconds - pivotedAt(wind, point).downwind / windConfig.gustSpeed, gustiness);

/**
 * The wind's speed in metres a second where all of it reaches, before the weather's `wind`, in a gust of
 * `gust`, from 0 in a lull to 1 at a peak.
 */
export const windSpeedOf = (gust: number): number => lerp(windConfig.calm, windConfig.gusting, gust);

/** The wind's speed at `seconds` where all of it reaches, in metres a second, before the weather's `wind`. */
export const windSpeedAt = (seconds: number, gustiness = 1): number => windSpeedOf(gustAt(seconds, gustiness));

/**
 * TSL: {@link gustAt} in a shader, the gust at time `t`, swinging as widely as `gustiness` says.
 */
const windGust = (t: Node<'float'>, gustiness: Node<'float'>): Node<'float'> => {
    const swing = gustWaves.reduce<Node<'float'>>(
        (sum, [frequency, phase, amplitude]) => sum.add(sin(t.mul(frequency).add(phase)).mul(amplitude)),
        float(0),
    );
    return smoothstep(0, 1, swing.mul(gustiness).add(gustBase));
};

/** TSL: how far `position` (world x, z) lies along the wind in `x`, and across it in `y`, as {@link pivotedAt} has it. */
export const alongWind = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec2'> => {
    const { u_weather, u_windPivot } = shared;
    const off = position.sub(u_windPivot.xy).toVar();
    return vec2(dot(off, u_weather.xy), dot(off, vec2(u_weather.y.negate(), u_weather.x))).add(u_windPivot.zw);
};

/**
 * TSL: the gust where a front sweeping along the wind (`u_weather.xy`) has got to at `position` (world x, z)
 * now, as {@link gustAtPoint} gives it, as widely as the weather's gustiness (`u_weatherWind.x`) swings it.
 */
export const windGustAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    windGust(shared.u_time.sub(alongWind(shared, position).x.div(windConfig.gustSpeed)), shared.u_weatherWind.x);
