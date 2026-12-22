import { clamp, dot, floor, fract, max, mix, mod, normalize, pow, sin, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { WeatherTraits } from '../../types/weather';

/**
 * The banks the haze lies in when the weather makes it patchy: noise cells this many metres across, repeating
 * after `cells` of them, so the drift of the air can wrap without a seam.
 */
export const hazeBankConfig = { meters: 28, cells: 256 } as const;

/** Metres the air can drift before it wraps round to where its banks repeat. */
export const hazeBankPeriod = hazeBankConfig.meters * hazeBankConfig.cells;

/** The colour of a flash of lightning. */
export const lightningColor = vec3(0.75, 0.82, 1.0);

/** A value from 0 to 1 for each cell of the haze's banks, repeating after `hazeBankConfig.cells` of them. */
const hazeBankHash = (cell: Node<'vec2'>): Node<'float'> =>
    fract(sin(dot(mod(cell, hazeBankConfig.cells), vec2(127.1, 311.7))).mul(43758.5453));

/** TSL: how thick the haze lies at `position`, from 0 in a thin gap to 1 in a bank, drifting on the wind. */
const hazeBank = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> => {
    const p = position.sub(shared.u_weatherWind.zw).div(hazeBankConfig.meters);
    const cell = floor(p).toVar();
    const f = fract(p);
    const u = f.mul(f).mul(f.mul(-2).add(3));
    const a = hazeBankHash(cell);
    const b = hazeBankHash(cell.add(vec2(1, 0)));
    const c = hazeBankHash(cell.add(vec2(0, 1)));
    const d = hazeBankHash(cell.add(vec2(1, 1)));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
};

/** TSL: the haze's density under the weather: thicker or thinner, never thinner than its floor, and in banks. */
const weatheredHaze = (shared: SharedUniforms, density: Node<'float'>, position: Node<'vec2'>): Node<'float'> => {
    const thick = max(density.mul(shared.u_weatherAir.z), shared.u_weatherAir.w);
    return thick.mul(shared.u_weatherWind.y.mul(hazeBank(shared, position).mul(2).sub(1)).add(1));
};

/**
 * TSL: layer `layer` of the air at `position` (see `channels` in atmosphereBlend.ts), `open` to the sky as far
 * as that says: the fill and the sun dimmed under cloud, lightning flashing, the haze thickened, tinted and lit
 * as mist by the sky's `fill` there. Layers past the haze are as they are.
 */
export const weatheredAir = (
    shared: SharedUniforms,
    air: Node<'vec4'>,
    layer: number,
    open: Node<'float'>,
    position: Node<'vec2'>,
    fill: Node<'vec3'>,
): Node<'vec4'> => {
    const { u_weatherAir, u_weatherFlash, u_weatherGlow, u_weatherHaze } = shared;
    const flash = lightningColor.mul(u_weatherFlash.w).mul(u_weatherFlash.z).mul(open);
    const dimmed = (factor: Node<'float'>) => air.rgb.mul(mix(1, factor, open));
    switch (layer) {
        case 0:
            return vec4(dimmed(u_weatherAir.x).add(flash), air.a);
        case 1:
            return vec4(dimmed(u_weatherAir.x).add(flash.mul(0.4)), air.a);
        case 2:
            return vec4(dimmed(u_weatherAir.y), air.a);
        case 3:
            return vec4(
                mix(air.rgb, max(air.rgb, fill.mul(0.9)), u_weatherGlow.mul(open))
                    .mul(mix(vec3(1), u_weatherHaze.rgb, open))
                    .add(flash.mul(0.3)),
                mix(air.a, weatheredHaze(shared, air.a, position), open),
            );
        default:
            return air;
    }
};

/**
 * TSL: layer `layer` of the sky's soft copy (see `skyChannels` in AtmosphereMap.ts) under the weather: 0 haze,
 * 1 zenith and stars, 2 sun and cloud cover.
 */
export const weatheredSky = (
    shared: SharedUniforms,
    air: Node<'vec4'>,
    layer: number,
    position: Node<'vec2'>,
): Node<'vec4'> => {
    const { u_weatherAir, u_weatherGlow, u_weatherHaze } = shared;
    const cover = clamp(u_weatherHaze.a, 0, 1);
    switch (layer) {
        case 0:
            return vec4(
                air.rgb
                    .mul(u_weatherHaze.rgb)
                    .mul(mix(1, u_weatherAir.x, 0.5))
                    .mul(u_weatherGlow.add(1)),
                weatheredHaze(shared, air.a, position),
            );
        case 1:
            return vec4(air.rgb.mul(u_weatherAir.x).mul(u_weatherHaze.rgb), air.a.mul(cover.oneMinus()));
        case 2:
            return vec4(air.rgb.mul(u_weatherAir.y), clamp(air.a.add(u_weatherHaze.a), 0, 1));
        default:
            return air;
    }
};

/**
 * TSL: lightning seen in the sky along `direction`: overhead the whole deck lights up, from far off only the
 * horizon towards the strike.
 */
export const lightningInSky = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> => {
    const flash = shared.u_weatherFlash;
    const toward = max(dot(normalize(direction.xz.add(1e-4)), flash.xy), 0);
    const horizon = smoothstep(-0.05, 0.35, direction.y).oneMinus();
    const far = pow(toward, 3).mul(horizon).mul(0.6);
    return lightningColor.mul(flash.w).mul(mix(far, 1, flash.z));
};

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
