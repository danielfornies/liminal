import {
    Color,
    type Data3DTexture,
    type DataArrayTexture,
    DataTexture,
    type IUniform,
    Matrix4,
    type Texture,
    Vector3,
    Vector4,
} from 'three';

/** Vectors holding the light field's floor planes, four slots each: `lightFieldConfig.slots` squared over 4. */
export const lightFieldLevelVectors = 25;

/** Spots lit at once around the player, four vectors each. Matches `SPOT_COUNT` in the spots shader. */
export const spotCount = 16;

/** Point lights whose reach past walls is drawn ahead of the frame. Matches `POINT_REACH_COUNT` in the spots shader. */
export const pointReachCount = 8;

/** How many ripples the water remembers at once. Matches `RIPPLE_COUNT` in the water shader. */
export const rippleCount = 32;

/** Uniforms every patched material shares by reference, so one update reaches them all. */
export type SharedUniforms = {
    u_time: IUniform<number>;
    u_reflectionMap: IUniform<Texture | null>;
    /** World position to reflection texture coordinates. */
    u_reflectionMatrix: IUniform<Matrix4>;
    /** From 0 to 1; 0 while no reflection was rendered this frame. */
    u_reflectionIntensity: IUniform<number>;
    /** World height of the mirror plane: floors far above or below it show no reflection. */
    u_reflectionHeight: IUniform<number>;
    /** Strength of daylight where the player is, about 0 at night to 1 under a clear sun. */
    u_daylight: IUniform<number>;
    /** Unit vector towards the sun. */
    u_sunDirection: IUniform<Vector3>;
    u_sunColor: IUniform<Color>;
    /** The depth the sun sees from above, for what stands in its light: see `AtmosphereRig`. */
    u_sunShadow: IUniform<Texture | null>;
    /**
     * World position to the sun's shadow map coordinates and depth. All zeros until the sun's shadows are
     * first drawn, so whatever reads them stays dark until then.
     */
    u_sunShadowMatrix: IUniform<Matrix4>;
    /** Rings spreading on water: `x`, `z` in world metres, start time in seconds, strength. */
    u_ripples: IUniform<Vector4[]>;
    /** Someone wading: `x`, `z` in world metres and how hard the water churns around their legs, 0 when nobody wades. */
    u_wader: IUniform<Vector4>;
    /**
     * The water the wader drives before them: its momentum along `x` and `z` in metres a second, which lags their
     * own, and how much of their body is in it, from 0.3 at the ankles to 1.2 at the waist.
     */
    u_waderFlow: IUniform<Vector4>;
    /** How the fixtures' light spreads around the player: see `LightField`. */
    u_lightField: IUniform<Data3DTexture | null>;
    /** The light field's wrapping width in metres, its bottom, its layer count and its light range. */
    u_lightFieldSpan: IUniform<Vector4>;
    /** Scales the fixtures' fill light from the light field. */
    u_lightFieldStrength: IUniform<number>;
    /**
     * The floor plane of the chunk in each slot of the light field, four slots to a vector: every chunk's
     * cells are baked from its own floor up, so a sunken wing and a raised one each get the whole range.
     */
    u_lightFieldLevels: IUniform<Vector4[]>;
    /** Top-down map of the walls around the player, wrapping like the light field: see `occlusionConfig`. */
    u_lightOcclusion: IUniform<DataTexture | null>;
    /** How far each point light reaches past the walls around it, a tile a light: see `PointReach`. */
    u_pointReach: IUniform<Texture | null>;
    /** Each point light's tile: its world `x`, `z`, the half width it covers in metres, and 1 once drawn. */
    u_pointReachTiles: IUniform<Vector4[]>;
    /** The spots nearest the player, four vectors each: see `SpotLights`. */
    u_spots: IUniform<Vector4[]>;
    /** The air around the player, layer by layer: see `AtmosphereMap`. */
    u_atmosphere: IUniform<DataArrayTexture | null>;
    /** The air the sky shows, coarse and soft over the same window: haze, zenith, and sun with cloud cover. */
    u_skyAir: IUniform<DataArrayTexture | null>;
    /** The atmosphere map's world corner `x`, `z`, its width in metres, and how fast haze thins with height. */
    u_atmosphereWindow: IUniform<Vector4>;
    /** World height the haze thins above: the floor the player has lately stood on, followed slowly. */
    u_hazeBase: IUniform<number>;
    /**
     * The weather now (see `rendering/weather/wind.ts`): the unit vector the wind blows towards in `x`, `y`
     * (world x, z), how hard it rains, as a share of a downpour, in `z`, and how hard it blows in `w`, 1 as usual.
     */
    u_weather: IUniform<Vector4>;
    /** What the weather does to the open air (see `WeatherTraits`): `fill`, `sun`, `haze` and `hazeFloor`. */
    u_weatherAir: IUniform<Vector4>;
    /** The weather's `hazeTint`, and the cloud cover it adds. */
    u_weatherHaze: IUniform<Vector4>;
    /** The weather's `gustiness`, how much the haze swells and thins in banks, and how far the air has drifted, `x`, `z`. */
    u_weatherWind: IUniform<Vector4>;
    /** How far the clouds have drifted on the wind, `x`, `z`, and how far they have reshaped: see `cloudConfig`. */
    u_cloudDrift: IUniform<Vector3>;
    /** Lightning: the unit vector `x`, `z` towards the strike, how near it is from 0 to 1, and how bright it flashes now. */
    u_weatherFlash: IUniform<Vector4>;
    /** How far the haze of the open air is lit as mist by the sky's fill, from 0 to 1 (`hazeGlow`). */
    u_weatherGlow: IUniform<number>;
    /**
     * How soaked whatever lies in the rain near the player is, from 0 to 1: it soaks up as the rain falls and
     * dries slowly once it stops. 0 where no rain falls near, so surfaces skip all their rain work there.
     */
    u_rainSoak: IUniform<number>;
    /** The height of the highest thing over each patch of ground around the player (see `CoverMap`). */
    u_cover: IUniform<Texture | null>;
    /** Where that map lies: its least world x and z, one over its size, and the height it looks down from. */
    u_coverWindow: IUniform<Vector4>;
    /** The grain every lit surface shares (see `grainTexture.ts`): one texel of no change until it is baked. */
    u_grain: IUniform<Texture>;
};

/** A texture of one texel holding the grain's centre, which changes nothing. */
const neutralGrain = (): DataTexture => {
    const texture = new DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
    texture.needsUpdate = true;
    return texture;
};

export const createSharedUniforms = (): SharedUniforms => ({
    u_time: { value: 0 },
    u_reflectionMap: { value: null },
    u_reflectionMatrix: { value: new Matrix4() },
    u_reflectionIntensity: { value: 0 },
    u_reflectionHeight: { value: 0 },
    u_daylight: { value: 1 },
    u_sunDirection: { value: new Vector3(0, 1, 0) },
    u_sunColor: { value: new Color(1, 1, 1) },
    u_sunShadow: { value: null },
    u_sunShadowMatrix: { value: new Matrix4().makeScale(0, 0, 0) },
    u_ripples: { value: Array.from({ length: rippleCount }, () => new Vector4(0, 0, -100, 0)) },
    u_wader: { value: new Vector4(0, 0, 0, 0) },
    u_waderFlow: { value: new Vector4(0, 0, 0, 0) },
    u_lightField: { value: null },
    u_lightFieldSpan: { value: new Vector4(160, -12, 36, 4) },
    u_lightFieldStrength: { value: 1 },
    u_lightFieldLevels: { value: Array.from({ length: lightFieldLevelVectors }, () => new Vector4()) },
    u_lightOcclusion: { value: null },
    u_pointReach: { value: null },
    u_pointReachTiles: { value: Array.from({ length: pointReachCount }, () => new Vector4()) },
    u_spots: { value: Array.from({ length: spotCount * 4 }, () => new Vector4(0, 0, 0, -1)) },
    u_atmosphere: { value: null },
    u_skyAir: { value: null },
    u_atmosphereWindow: { value: new Vector4(0, 0, 1, 0) },
    u_hazeBase: { value: 0 },
    u_weather: { value: new Vector4(1, 0, 1, 1) },
    u_weatherAir: { value: new Vector4(1, 1, 1, 0) },
    u_weatherHaze: { value: new Vector4(1, 1, 1, 0) },
    u_weatherWind: { value: new Vector4(1, 0, 0, 0) },
    u_cloudDrift: { value: new Vector3() },
    u_weatherFlash: { value: new Vector4(1, 0, 0, 0) },
    u_weatherGlow: { value: 0 },
    u_rainSoak: { value: 0 },
    u_cover: { value: null },
    u_coverWindow: { value: new Vector4(1e9, 1e9, 1, 0) },
    u_grain: { value: neutralGrain() },
});
