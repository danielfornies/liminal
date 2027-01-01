import { type MeshStandardMaterial, NormalGAPacking, RGBA_ASTC_4x4_Format } from 'three';
import { materialReference, normalMap } from 'three/tsl';
import type { Node } from 'three/webgpu';

/**
 * The normal of a surface whose normal map is packed as `writeAstcPair` packs it, its slope along `u` in the colours and the
 * one along `v` in the alpha; undefined for any other, which three.js reads by itself.
 */
export const pairedNormalOf = (material: Pick<MeshStandardMaterial, 'normalMap'>): Node<'vec3'> | undefined => {
    if (material.normalMap?.format !== RGBA_ASTC_4x4_Format) return undefined;

    const normal = normalMap(materialReference('normalMap', 'texture'), materialReference('normalScale', 'vec2'));
    normal.unpackNormalMode = NormalGAPacking;
    return normal;
};
