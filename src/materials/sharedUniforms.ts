import { Color, type IUniform, Matrix4, type Texture, Vector3, Vector4 } from 'three';

/** How many ripples the water remembers at once. Matches `RIPPLE_COUNT` in the water shader. */
export const rippleCount = 12;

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
});
