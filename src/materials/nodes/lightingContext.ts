import type { Node, NodeBuilder } from 'three/webgpu';
import { nodeOf } from './nodeOf';

/** What three.js's lighting keeps in the builder's context while a material's light is gathered. */
type LightingContext = {
    irradiance: Node<'vec3'>;
    iblIrradiance: Node<'vec3'>;
    radiance: Node<'vec3'>;
    reflectedLight: {
        directDiffuse: Node<'vec3'>;
        directSpecular: Node<'vec3'>;
        indirectDiffuse: Node<'vec3'>;
        indirectSpecular: Node<'vec3'>;
    };
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const contextOf = (builder: NodeBuilder): Record<string, unknown> => {
    const { context } = builder;
    if (!isRecord(context)) throw new Error('The node builder has no context');
    return context;
};

const nodeIn = <TNodeType>(record: Record<string, unknown>, key: string): Node<TNodeType> =>
    nodeOf<TNodeType>(record[key], `The lighting context's ${key}`);

/** The lighting context of `builder`, checked to hold what three.js's lighting puts there. */
export const lightingContextOf = (builder: NodeBuilder): LightingContext => {
    const context = contextOf(builder);
    const reflected = context.reflectedLight;
    if (!isRecord(reflected)) throw new Error('The lighting context has no reflected light');
    return {
        irradiance: nodeIn(context, 'irradiance'),
        iblIrradiance: nodeIn(context, 'iblIrradiance'),
        radiance: nodeIn(context, 'radiance'),
        reflectedLight: {
            directDiffuse: nodeIn(reflected, 'directDiffuse'),
            directSpecular: nodeIn(reflected, 'directSpecular'),
            indirectDiffuse: nodeIn(reflected, 'indirectDiffuse'),
            indirectSpecular: nodeIn(reflected, 'indirectSpecular'),
        },
    };
};

/**
 * The normal three.js would light the surface with, before any variant of the material bends it. It is
 * there from the start of the material's setup, before the lighting context is.
 */
export const baseNormalOf = (builder: NodeBuilder): Node<'vec3'> => {
    const setupNormal = contextOf(builder).setupNormal;
    if (typeof setupNormal !== 'function') throw new Error('The node builder has no normal');
    return nodeOf<'vec3'>(setupNormal(), 'The surface normal');
};

/**
 * Lights the surface with `normal` from here on: three.js asks the context for the normal as it first needs it,
 * after the material's variants are set up, and reads it as built in the main shader rather than in a sub-build
 * of its own, so a normal worked out with the surface's roughness and colour is built once.
 */
export const replaceNormal = (builder: NodeBuilder, normal: Node<'vec3'>): void => {
    contextOf(builder).setupNormal = () => normal;
};
