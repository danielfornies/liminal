import {
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    fract,
    If,
    int,
    max,
    min,
    mix,
    normalize,
    pow,
    sin,
    smoothstep,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { WeatherTraits } from '../../types/weather';
import { atmosphereTexels } from '../atmosphere/atmosphereMapConfig';
import { fogNoiseConfig, fogNoiseLayer } from '../atmosphere/fogNoise';
import type { Bolt } from './Lightning';
import { raisedByBreak, sunBreakConfig } from './sunBreaks';

/**
 * How a wall of fog thickens the haze in the middle of it, and how much of the haze is left in the clear between two,
 * where the weather gathers all it has into walls. A place keeps at least `ownKept` of the haze that is its own.
 */
const fogWallConfig = { clear: 0.14, thickest: 2.1, ownKept: 0.8 } as const;

/**
 * How much brighter thick fog is than thin, as a share of its light, by the banks and billows it lies in and by its walls.
 * Fog of one brightness all through hides that it moves.
 */
const fogShadeConfig = { banks: 0.62, billows: 0.45, walls: 0.4 } as const;

/**
 * The mist low over the ground: how much it adds to the haze per metre at its thickest, how high it stands between
 * its hollows and its crests. `pale` is how far mist loses the colour of its place, `lampGlow` how brightly it takes the
 * lamps' light, `body` how far it veils what is near rather than closing in only beyond, and `overhead` how much
 * thicker it hides the sky.
 */
const groundMistConfig = {
    perMeter: 0.17,
    height: [0.4, 2.8],
    pale: 0.75,
    lampGlow: 0.1,
    body: 0.5,
    overhead: 1.5,
} as const;

/**
 * How hard it rains or blows between two walls of haze against the weather's own, and how far into a wall it comes down in
 * full. It never comes down harder than that: rain costs by how hard it falls.
 */
const squallConfig = { between: 0.35, fullFrom: 0.6 } as const;

/**
 * The least haze per metre, as the weather's own floor has it, from which it begins to take the sky's colour in front of
 * what is far, and from which it does wholly.
 */
const meltsFrom = [0.03, 0.075] as const;

/** The colour of a flash of lightning. */
export const lightningColor = vec3(0.75, 0.82, 1.0);

/** TSL: the fog's noise at a world point, the air having `drifted` so far, at so many `meters` to a texel of it. */
const fogNoiseAt = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    drifted: Node<'vec2'>,
    meters: number,
): Node<'vec4'> => {
    const { texels } = fogNoiseConfig;
    const tile = fract(position.sub(drifted).div(texels * meters));
    return shared.u_atmosphere
        .sample(tile.mul(texels).add(0.5).div(atmosphereTexels))
        .depth(int(fogNoiseLayer))
        .level(float(0));
};

/**
 * TSL: how the fog lies at a world point: its banks in `x`, its walls in `y` and its billows low down in `z`, each from 0
 * where it is thin to 1. Whatever looks through it reads this once a place.
 */
export const fogLyingAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec3'> =>
    Fn(() => {
        const fine = fogNoiseAt(shared, position, shared.u_weatherWind.zw, fogNoiseConfig.fineMeters);
        const lies = vec3(fine.r, 0.5, fine.b).toVar();
        If(shared.u_fogWalls.z.greaterThan(0), () => {
            lies.y.assign(fogNoiseAt(shared, position, shared.u_fogWalls.xy, fogNoiseConfig.wallMeters).g);
        });
        return lies;
    })();

/** TSL: how much thicker the haze is for the walls of fog the weather gathers it into, 1 where it gathers it into none. */
const thickenedByWalls = (shared: SharedUniforms, lies: Node<'vec3'>): Node<'float'> =>
    mix(1, mix(fogWallConfig.clear, fogWallConfig.thickest, lies.y), shared.u_fogWalls.z);

/** TSL: the haze's density under the weather: thicker or thinner, never thinner than its floor, in banks and walls. */
const weatheredHaze = (shared: SharedUniforms, density: Node<'float'>, lies: Node<'vec3'>): Node<'float'> => {
    const { u_weatherAir, u_weatherWind } = shared;
    const thick = max(density.mul(u_weatherAir.z), u_weatherAir.w);
    const gathered = thick.mul(u_weatherWind.y.mul(lies.x.mul(2).sub(1)).add(1)).mul(thickenedByWalls(shared, lies));
    return max(gathered, density.mul(min(u_weatherAir.z, 1)).mul(fogWallConfig.ownKept));
};

/** TSL: how brightly fog that lies so is lit, as a factor on its colour. */
const fogShade = (shared: SharedUniforms, lies: Node<'vec3'>): Node<'float'> => {
    const { banks, billows, walls } = fogShadeConfig;
    const { x: bank, y: wall, z: billow } = lies.sub(0.5);
    return bank
        .mul(banks)
        .add(billow.mul(billows).mul(shared.u_groundMist))
        .mul(shared.u_weatherWind.y)
        .add(wall.mul(walls).mul(shared.u_fogWalls.z))
        .add(1);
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
 * says, where the fog `lies` so: thickest at the player's feet and below, its top rising and sinking in billows that roll on the wind.
 */
export const groundMistAt = (
    shared: SharedUniforms,
    position: Node<'vec3'>,
    open: Node<'float'>,
    lies: Node<'vec3'>,
): Node<'float'> => {
    const { perMeter, height } = groundMistConfig;
    const density = float(0).toVar();
    If(shared.u_groundMist.greaterThan(0), () => {
        const billow = lies.z;
        const above = max(position.y.sub(shared.u_hazeBase), 0);
        density.assign(
            exp(above.div(mix(height[0], height[1], billow)).negate())
                .mul(billow.mul(billow).mul(1.5).add(0.06))
                .mul(shared.u_groundMist)
                .mul(open)
                .mul(perMeter)
                .mul(thickenedByWalls(shared, lies)),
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
 * as mist by the sky's `fill` there, the fog lying as `lies` says. Layers past the haze are as they are.
 */
export const weatheredAir = (
    shared: SharedUniforms,
    air: Node<'vec4'>,
    layer: number,
    open: Node<'float'>,
    fill: Node<'vec3'> = vec3(0),
    lies: Node<'vec3'> = vec3(0.5),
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
                    max(u_groundMist, smoothstep(...meltsFrom, shared.u_weatherAir.w)).mul(open),
                )
                    .mul(mix(1, fogShade(shared, lies), open))
                    .add(flash.mul(0.3)),
                mix(air.a, weatheredHaze(shared, air.a, lies), open),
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
        case 0: {
            const lies = fogLyingAt(shared, position).toVar();
            return vec4(
                skyHaze(shared, air.rgb).mul(fogShade(shared, lies)),
                weatheredHaze(shared, air.a, lies).mul(u_groundMist.mul(groundMistConfig.overhead).add(1)),
            );
        }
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

/** TSL: how near the way to the last strike `direction` lies, from 0 on the far side of the sky to 1 on the strike itself. */
export const towardStrike = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'float'> => {
    const { u_weatherFlash, u_boltLook } = shared;
    const height = u_boltLook.w;
    const struck = vec3(u_weatherFlash.x.mul(cos(height)), sin(height), u_weatherFlash.y.mul(cos(height)));
    return max(dot(direction, struck), 0);
};

/**
 * TSL: lightning seen in the sky along `direction`: overhead the whole deck lights up, brightest round the strike, from
 * far off only the horizon towards it.
 */
export const lightningInSky = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> => {
    const flash = shared.u_weatherFlash;
    const toward = max(dot(normalize(direction.xz.add(1e-4)), flash.xy), 0);
    const horizon = smoothstep(-0.05, 0.35, direction.y).oneMinus();
    // The flash of a storm cloud stays in the cloud, which shows it itself.
    const far = pow(toward, 3).mul(horizon).mul(0.6).mul(shared.u_thunder.x.mul(-0.7).add(1));
    const near = pow(towardStrike(shared, direction), 5).mul(1.3).add(0.42);
    return lightningColor.mul(flash.w).mul(mix(far, near, flash.z));
};

/** Where the air has drifted on the wind, in metres, and the lightning now: what the weather tells the shaders. */
export type WeatherAirState = {
    traits: WeatherTraits;
    drift: Vec2;
    /** The same for its walls of fog, which go their own pace. */
    wallDrift: Vec2;
    /**
     * The unit vector `[x, z]` towards the last strike, how near it is from 0 to 1, how high over the horizon it lit the
     * sky, in radians, how bright it flashes now, and its bolt.
     */
    flash: { toward: Vec2; near: number; height: number; brightness: number; bolt?: Bolt };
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
export const showWeatherAir = (shared: SharedUniforms, { traits, drift, wallDrift, flash }: WeatherAirState): void => {
    shared.u_weatherAir.value.set(traits.fill, traits.sun, traits.haze, traits.hazeFloor);
    shared.u_weatherHaze.value.set(...traits.hazeTint, traits.clouds);
    shared.u_weatherWind.value.set(traits.gustiness, traits.banks * 0.85, drift[0], drift[1]);
    shared.u_fogWalls.value.set(wallDrift[0], wallDrift[1], traits.walls);
    shared.u_weatherFlash.value.set(flash.toward[0], flash.toward[1], flash.near, flash.brightness);
    if (flash.bolt) {
        const { from, to, seed, level, width } = flash.bolt;
        shared.u_bolt.value.set(...from, ...to);
        shared.u_boltLook.value.set(seed, level, width, flash.height);
    }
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

/** How much thicker the haze lies for the walls of fog than the weather's own, where they lie as `wall`, from 0 to 1. */
export const thickenedByWall = (wall: number, { walls }: Pick<WeatherTraits, 'walls'>): number =>
    lerp(1, lerp(fogWallConfig.clear, fogWallConfig.thickest, wall), walls);

/**
 * The share of the weather's rain, snow or blown sand that comes down where the walls of haze lie as `wall`, from 0 to 1. So a wall is
 * seen crossing the land, and then it pours.
 */
export const squallAt = (wall: number, { walls }: Pick<WeatherTraits, 'walls'>): number =>
    lerp(1, lerp(squallConfig.between, 1, Math.min(1, wall / squallConfig.fullFrom)), walls);

/** How much wider the eye opens under the weather, in a place `open` to the sky as far as that says. */
export const weatherExposure = (open: number, traits: WeatherTraits): number => {
    const { fromFill, opens, widest } = weatherEyeConfig;
    const kept = fromFill * traits.fill + (1 - fromFill) * traits.sun;
    return 1 + (Math.min(widest, (1 / Math.max(kept, 0.05)) ** opens) - 1) * open;
};

/** The haze's density per metre under the weather, in a place `open` to the sky as far as that says, without its banks. */
export const weatheredHazeDensity = (density: number, open: number, traits: WeatherTraits): number =>
    density + (Math.max(density * traits.haze, traits.hazeFloor) - density) * open;
