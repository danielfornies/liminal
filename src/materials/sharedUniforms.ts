import {
    Color,
    type Data3DTexture,
    type DataArrayTexture,
    type IUniform,
    Matrix4,
    type Texture,
    Vector3,
    Vector4,
} from 'three';

/** How many ripples the water remembers at once. Matches `RIPPLE_COUNT` in the water shader. */
export const rippleCount = 24;

/** Uniforms every patched material shares by reference, so one update reaches them all. */
export type SharedUniforms = {
    u_time: IUniform<number>;
    u_reflectionMap: IUniform<Texture | null>;
    /** World position to reflection texture coordinates. */
    u_reflectionMatrix: IUniform<Matrix4>;
    /** From 0 to 1; 0 while no reflection was rendered this frame. */
    u_reflectionIntensity: IUniform<number>;
    /** Strength of daylight where the player is, about 0 at night to 1 under a clear sun. */
    u_daylight: IUniform<number>;
    /** Unit vector towards the sun. */
    u_sunDirection: IUniform<Vector3>;
    u_sunColor: IUniform<Color>;
    /** Rings spreading on water: `x`, `z` in world metres, start time in seconds, strength. */
    u_ripples: IUniform<Vector4[]>;
    /** Someone wading: `x`, `z` in world metres and how hard the water churns around their legs, 0 when nobody wades. */
    u_wader: IUniform<Vector4>;
    /** How the fixtures' light spreads around the player: see `LightField`. */
    u_lightField: IUniform<Data3DTexture | null>;
    /** The light field's wrapping width in metres, its bottom, its layer count and its light range. */
    u_lightFieldSpan: IUniform<Vector4>;
    /** Scales the fixtures' fill light from the light field. */
    u_lightFieldStrength: IUniform<number>;
    /** The air around the player, layer by layer: see `AtmosphereMap`. */
    u_atmosphere: IUniform<DataArrayTexture | null>;
    /** The air the sky shows, coarse and soft over the same window: haze, zenith, and sun with cloud cover. */
    u_skyAir: IUniform<DataArrayTexture | null>;
    /** The atmosphere map's world corner `x`, `z`, its width in metres, and how fast haze thins with height. */
    u_atmosphereWindow: IUniform<Vector4>;
};

export const createSharedUniforms = (): SharedUniforms => ({
    u_time: { value: 0 },
    u_reflectionMap: { value: null },
    u_reflectionMatrix: { value: new Matrix4() },
    u_reflectionIntensity: { value: 0 },
    u_daylight: { value: 1 },
    u_sunDirection: { value: new Vector3(0, 1, 0) },
    u_sunColor: { value: new Color(1, 1, 1) },
    u_ripples: { value: Array.from({ length: rippleCount }, () => new Vector4(0, 0, -100, 0)) },
    u_wader: { value: new Vector4(0, 0, 0, 0) },
    u_lightField: { value: null },
    u_lightFieldSpan: { value: new Vector4(160, -12, 36, 4) },
    u_lightFieldStrength: { value: 1 },
    u_atmosphere: { value: null },
    u_skyAir: { value: null },
    u_atmosphereWindow: { value: new Vector4(0, 0, 1, 0) },
});
