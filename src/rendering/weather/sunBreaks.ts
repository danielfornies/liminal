import { dot, float, max, min, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { smoothstep } from '../../shared/math';
import { valueNoise } from '../../shared/random';
import type { WeatherTraits } from '../../types/weather';

/**
 * Breaks in the cloud. In a place dimmer than the day over it, as under the trees of a forest
 * (`Atmosphere.sunBreaks`), the sun comes out now and then: the ground lights in patches, beams stand under the
 * crowns, and half a minute later a cloud takes it all away again.
 */
export const sunBreakConfig = {
    /** Seconds from one swell of the light to the next, roughly. */
    swellSeconds: 50,
    /** How far the light must swell before the sun shows, and where it stands in full. */
    shows: [0.22, 0.52],
    /** How much of the sun the weather must let through for any break, and for a full one. */
    weather: [0.35, 0.95],
    /** The luminance the sun reaches in a full break, where it is dimmer, and the most it is raised by. */
    level: 1.9,
    mostRaised: 6,
    /** How much brighter the light of the open sky gets in a full break, so shade stays shade and not night. */
    fills: 1.1,
    /** How much of the cloud overhead a full break clears. */
    clears: 0.45,
} as const;

/** How far the sun is out at `seconds` under a weather, from 0 behind the cloud to 1 in the clear. */
export const sunBreakAt = (seconds: number, { sun, rain }: Pick<WeatherTraits, 'sun' | 'rain'>): number => {
    const { swellSeconds, shows, weather } = sunBreakConfig;
    const allowed = smoothstep(weather[0], weather[1], sun) * (1 - Math.min(1, rain * 3));
    if (allowed <= 0) return 0;

    const swell = valueNoise(seconds / swellSeconds, 0.5, 8821);
    return smoothstep(shows[0], shows[1], swell) * allowed;
};

/** TSL: what a break in the cloud multiplies sunlight of colour `sun` by: dim light swells, a bright day's stays. */
export const raisedByBreak = (shared: SharedUniforms, sun: Node<'vec3'>): Node<'float'> => {
    const { level, mostRaised } = sunBreakConfig;
    const luminance = max(dot(sun, vec3(0.2126, 0.7152, 0.0722)), 0.02);
    return min(max(float(level).div(luminance), 1), mostRaised)
        .sub(1)
        .mul(shared.u_sunBreak)
        .add(1);
};
