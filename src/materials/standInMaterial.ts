import { ShaderMaterial } from 'three';
import standInFragment from './glsl/standIn.frag.glsl?raw';
import standInVertex from './glsl/standIn.vert.glsl?raw';
import type { SharedUniforms } from './sharedUniforms';
import { airParameters } from './surfaceShader';

/**
 * How bright a stand-in's fill from the room environment is, as a factor on its place's environment
 * intensity: matched by eye against the chunk it stands in for.
 */
export const standInLight = { environmentFill: 0.35 } as const;

/**
 * The one material of every stand-in (see `construction/standIn.ts`): lit by the air of its own place
 * alone, its sky and ground fill and its sun, with no light field, spots or shadows, and fogged with the
 * haze along the view ray like every other surface. `u_presence` dithers it in and out.
 */
export const createStandInMaterial = (shared: SharedUniforms): ShaderMaterial =>
    new ShaderMaterial({
        uniforms: {
            ...shared,
            u_environmentFill: { value: standInLight.environmentFill },
            u_presence: { value: 1 },
        },
        vertexShader: standInVertex,
        fragmentShader: `#include <common>\n${airParameters}\n${standInFragment}`,
    });
