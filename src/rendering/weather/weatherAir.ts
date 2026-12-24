import {
    clamp,
    dot,
    exp,
    float,
    floor,
    fract,
    If,
    max,
    mix,
    mod,
    normalize,
    pow,
    sin,
    smoothstep,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { WeatherTraits } from '../../types/weather';
import { raisedByBreak, sunBreakConfig } from './sunBreaks';

/**
 * The banks the haze lies in when the weather makes it patchy: noise cells this many metres across, repeating
 * after `cells` of them, so the drift of the air can wrap without a seam.
 */
export const hazeBankConfig = { meters: 28, cells: 256 } as const;

/** Metres the air can drift before it wraps round to where its banks repeat. */
export const hazeBankPeriod = hazeBankConfig.meters * hazeBankConfig.cells;

/**
 * The mist low over the ground: how much it adds to the haze per metre at its thickest, how high it stands between
 * its hollows and its crests, and how many times finer its billows are than the haze's banks (a power of two, so
 * they wrap with them). `pale` is how far mist loses the colour of its place, `lampGlow` how brightly it takes the
 * lamps' light, `body` how far it veils what is near rather than closing in only beyond, and `overhead` how much
 * thicker it hides the sky.
 */
const groundMistConfig = {
    perMeter: 0.2,
    height: [0.4, 2.8],
    finer: 4,
    pale: 0.75,
    lampGlow: 0.1,
    body: 0.5,
    overhead: 1.5,
} as const;

/** The colour of a flash of lightning. */
export const lightningColor = vec3(0.75, 0.82, 1.0);

/** A value from 0 to 1 for each cell of the haze's banks, repeating after `hazeBankConfig.cells` of them. */
const hazeBankHash = (cell: Node<'vec2'>): Node<'float'> =>
    fract(sin(dot(mod(cell, hazeBankConfig.cells), vec2(127.1, 311.7))).mul(43758.5453));

/**
 * TSL: how thick the haze lies at `position`, from 0 in a thin gap to 1 in a bank, drifting on the wind. The banks
 * are `finer` times smaller than `hazeBankConfig` lays them.
 */
const hazeBank = (shared: SharedUniforms, position: Node<'vec2'>, finer = 1): Node<'float'> => {
    const p = position.sub(shared.u_weatherWind.zw).div(hazeBankConfig.meters / finer);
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
 * TSL: the haze's colour out in the weather as the sky shows it, paler the more mist there is. In mist the surfaces
 * take the same colour, so what is far off melts into the sky rather than standing against it.
 */
const skyHaze = (shared: SharedUniforms, haze: Node<'vec3'>): Node<'vec3'> => {
    const grey = vec3(dot(haze, vec3(0.2126, 0.7152, 0.0722)));
    return mix(haze, grey, shared.u_groundMist.mul(groundMistConfig.pale))
        .mul(shared.u_openHaze)
        .mul(mix(1, shared.u_weatherAir.x, 0.5))
        .mul(shared.u_weatherGlow.add(1));
};

/**
 * TSL: what the mist low over the ground adds to the haze at `position`, per metre, `open` to the sky as far as that
 * says: thickest at the player's feet and below, its top rising and sinking in billows that roll on the wind.
 */
export const groundMistAt = (shared: SharedUniforms, position: Node<'vec3'>, open: Node<'float'>): Node<'float'> => {
    const { perMeter, height, finer } = groundMistConfig;
    const density = float(0).toVar();
    If(shared.u_groundMist.mul(open).greaterThan(0.001), () => {
        const billow = hazeBank(shared, position.xz, finer).toVar();
        const above = max(position.y.sub(shared.u_hazeBase), 0);
        density.assign(
            exp(above.div(mix(height[0], height[1], billow)).negate())
                .mul(billow.mul(billow).mul(1.3).add(0.15))
                .mul(shared.u_groundMist)
                .mul(open)
                .mul(perMeter),
        );
    });
    return density;
};

/**
 * TSL: what the haze lets through after `opticalDepth` of it: squared depth, as exponential-squared fog, clear near
 * the eye and closing in quickly beyond. Mist has more body close by.
 */
export const throughHaze = (shared: SharedUniforms, opticalDepth: Node<'float'>): Node<'float'> =>
    exp(mix(opticalDepth.mul(opticalDepth), opticalDepth, shared.u_groundMist.mul(groundMistConfig.body)).negate());

/** TSL: the light of the lamps, `field`, that the mist in the weather scatters towards the eye. */
export const lampsInMist = (shared: SharedUniforms, field: Node<'vec3'>, open: Node<'float'>): Node<'vec3'> =>
    field.mul(shared.u_groundMist.mul(open).mul(groundMistConfig.lampGlow));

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
    const { u_weatherFlash, u_weatherGlow, u_groundMist, u_openFill, u_openSun, u_openHaze } = shared;
    const flash = lightningColor.mul(u_weatherFlash.w).mul(u_weatherFlash.z).mul(open);
    const dimmed = (factor: Node<'vec3'>) => air.rgb.mul(mix(vec3(1), factor, open));
    switch (layer) {
        case 0:
            return vec4(dimmed(u_openFill).add(flash), air.a.mul(mix(1, shared.u_hourFill.g, open)));
        case 1:
            return vec4(
                dimmed(u_openFill)
                    .mul(shared.u_sunBreak.mul(open).mul(sunBreakConfig.fills).add(1))
                    .add(flash.mul(0.4)),
                air.a,
            );
        case 2:
            return vec4(dimmed(u_openSun).mul(mix(1, raisedByBreak(shared, air.rgb), open)), air.a);
        case 3:
            return vec4(
                mix(
                    mix(air.rgb, max(air.rgb, fill.mul(0.9)), u_weatherGlow.mul(open)).mul(
                        mix(vec3(1), u_openHaze, open),
                    ),
                    skyHaze(shared, air.rgb),
                    u_groundMist.mul(open),
                ).add(flash.mul(0.3)),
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
    const { u_weatherAir, u_weatherHaze, u_groundMist, u_hourSun, u_hourHaze, u_hourZenith } = shared;
    const cover = clamp(u_weatherHaze.a, 0, 1);
    switch (layer) {
        case 0:
            return vec4(
                skyHaze(shared, air.rgb),
                weatheredHaze(shared, air.a, position).mul(u_groundMist.mul(groundMistConfig.overhead).add(1)),
            );
        case 1:
            return vec4(
                air.rgb.mul(u_weatherAir.x).mul(u_weatherHaze.rgb).mul(u_hourZenith.rgb),
                air.a.add(u_hourZenith.w).mul(cover.oneMinus()),
            );
        case 2:
            return vec4(
                air.rgb.mul(u_weatherAir.y).mul(raisedByBreak(shared, air.rgb)).mul(u_hourSun),
                clamp(
                    air.a.mul(u_hourHaze.w).add(u_weatherHaze.a).sub(shared.u_sunBreak.mul(sunBreakConfig.clears)),
                    0,
                    1,
                ),
            );
        default:
            return air;
    }
};

/**
 * TSL: what the sun has left in the sky along `direction` after it has gone, or as it goes: a band low down on its side
 * of the world, faint all the way round.
 */
export const afterglow = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> => {
    const towards = dot(normalize(direction.xz.add(1e-4)), shared.u_sunsetWay)
        .mul(0.5)
        .add(0.5);
    const low = exp(max(direction.y, 0).mul(-6.5));
    return shared.u_hourGlow.mul(low).mul(towards.mul(towards).mul(towards).mul(0.94).add(0.06));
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

/** Puts the hour and the weather together for the surfaces: see `u_openFill`. */
const foldHour = ({
    u_weatherAir,
    u_weatherHaze,
    u_hourFill,
    u_hourSun,
    u_hourHaze,
    u_openFill,
    u_openSun,
    u_openHaze,
}: SharedUniforms): void => {
    const { x: fill, y: sun } = u_weatherAir.value;
    const { x, y, z } = u_weatherHaze.value;
    u_openFill.value.copy(u_hourFill.value).multiplyScalar(fill);
    u_openSun.value.copy(u_hourSun.value).multiplyScalar(sun);
    u_openHaze.value.set(u_hourHaze.value.x * x, u_hourHaze.value.y * y, u_hourHaze.value.z * z);
};

/** Hands the weather to every shader that reads the air, once the hour is known (`DayClock`). */
export const showWeatherAir = (shared: SharedUniforms, { traits, drift, flash }: WeatherAirState): void => {
    shared.u_weatherAir.value.set(traits.fill, traits.sun, traits.haze, traits.hazeFloor);
    shared.u_weatherHaze.value.set(...traits.hazeTint, traits.clouds);
    shared.u_weatherWind.value.set(traits.gustiness, traits.banks * 0.85, drift[0], drift[1]);
    shared.u_weatherFlash.value.set(flash.toward[0], flash.toward[1], flash.near, flash.brightness);
    shared.u_weatherGlow.value = traits.hazeGlow;
    shared.u_groundMist.value = traits.groundMist;
    shared.u_polarAurora.value = traits.aurora;
    foldHour(shared);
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
