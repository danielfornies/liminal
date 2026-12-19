import {
    AdditiveBlending,
    Color,
    Float32BufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    NormalBlending,
    ShaderMaterial,
    UniformsLib,
    UniformsUtils,
    Vector2,
    Vector3,
} from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { airParameters } from '../../materials/surfaceShader';
import { glslChannel } from '../atmosphere/atmosphereBlend';
import { coverGlsl } from './CoverMap';
import particleLight from './glsl/particleLight.glsl?raw';
import particleFragment from './glsl/particles.frag.glsl?raw';
import particleVertex from './glsl/particles.vert.glsl?raw';
import type { ParticleLook } from './particleLooks';

const shapeDefines = {
    streak: 'SHAPE_STREAK',
    mote: 'SHAPE_MOTE',
    puff: 'SHAPE_PUFF',
    flake: 'SHAPE_FLAKE',
    glow: 'SHAPE_GLOW',
} as const;

/**
 * The material motes of `look` are drawn with. `channel` is where their density sits in the air's vector
 * (see `particleChannels`); without one, as for mist, they are placed by their own attributes (`MIST`).
 */
export const createParticleMaterial = (
    look: ParticleLook,
    shared: SharedUniforms,
    channel?: number,
): ShaderMaterial => {
    const defines: Record<string, string | number> = { [shapeDefines[look.shape]]: '' };
    if (channel === undefined) defines.MIST = '';
    else {
        const { layer, component } = glslChannel(channel);
        defines.DENSITY_LAYER = layer;
        defines.DENSITY_COMPONENT = component;
    }
    if (look.fromSky) defines.FROM_SKY = '';
    return new ShaderMaterial({
        name: `particles:${look.shape}`,
        defines,
        uniforms: {
            ...UniformsUtils.clone(UniformsLib.fog),
            ...shared,
            u_center: { value: new Vector3() },
            u_boxSize: { value: new Vector3(look.radius * 2, look.above - look.below, look.radius * 2) },
            u_boxBottom: { value: look.below },
            u_travel: { value: new Vector3() },
            u_motion: { value: new Vector3(...look.velocity) },
            u_size: { value: new Vector2(...look.size) },
            u_wander: { value: look.wander },
            u_wanderHertz: { value: look.wanderHertz },
            u_fullDensity: { value: look.fullDensity },
            u_densityScale: { value: 1 },
            u_color: { value: new Color(look.color) },
            u_opacity: { value: look.opacity },
            u_glow: { value: look.glow ?? 0 },
            u_near: { value: new Vector2(...look.near) },
            u_pixelAngle: { value: 0.001 },
        },
        vertexShader: `#include <common>\n${airParameters}\n${coverGlsl}\n${particleLight}\n${particleVertex}`,
        fragmentShader: particleFragment,
        transparent: true,
        depthWrite: false,
        blending: look.blending === 'add' ? AdditiveBlending : NormalBlending,
        fog: true,
    });
};

/**
 * A unit quad drawn once for each of `count` motes, with room for each one's `a_seed` (where it starts)
 * and `a_random` (its threshold, size, phase and a spare draw), filled by the caller.
 */
export const createParticleGeometry = (count: number): InstancedBufferGeometry => {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
        'position',
        new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('a_seed', new InstancedBufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('a_random', new InstancedBufferAttribute(new Float32Array(count * 4), 4));
    geometry.instanceCount = count;
    return geometry;
};
