import { type IUniform, Matrix4, type Texture } from 'three';

/** Uniforms every patched material shares by reference, so one update reaches them all. */
export type SharedUniforms = {
    u_time: IUniform<number>;
    u_reflectionMap: IUniform<Texture | null>;
    /** World position to reflection texture coordinates. */
    u_reflectionMatrix: IUniform<Matrix4>;
    /** From 0 to 1; 0 while no reflection was rendered this frame. */
    u_reflectionIntensity: IUniform<number>;
};

export const createSharedUniforms = (): SharedUniforms => ({
    u_time: { value: 0 },
    u_reflectionMap: { value: null },
    u_reflectionMatrix: { value: new Matrix4() },
    u_reflectionIntensity: { value: 0 },
});
