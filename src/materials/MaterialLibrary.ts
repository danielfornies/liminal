import {
    Color,
    DoubleSide,
    type Material,
    MeshBasicMaterial,
    MeshStandardMaterial,
    type Texture,
    Vector2,
} from 'three';
import type { BatchSlot } from '../construction/MeshBatcher';
import { nextFrame, typedKeys } from '../shared/objects';
import {
    type EmissiveSpec,
    type GlassSpec,
    type MaterialKey,
    type MaterialSpec,
    materialCatalog,
    type StandardSpec,
} from './materialCatalog';
import type { SharedUniforms } from './sharedUniforms';
import { patchSurface } from './surfaceShader';
import type { TextureSet } from './textures/TexelCanvas';
import { createWaterMaterial } from './waterMaterial';

/** A material instance that animates, owned by one chunk and disposed of with it. */
export type AnimatedMaterial = { material: MeshBasicMaterial; baseColor: Color; seed: number };

/** How a material's meshes take part in rendering. */
export type MaterialRole = { castShadow: boolean; reflective: boolean };

const withAnisotropy = (textures: TextureSet | undefined, anisotropy: number): TextureSet | undefined => {
    for (const texture of [textures?.map, textures?.normalMap, textures?.roughnessMap]) {
        if (texture) texture.anisotropy = anisotropy;
    }
    return textures;
};

/** Builds every catalogue material once and hands them out by key. */
export class MaterialLibrary {
    private readonly materials = new Map<MaterialKey, Material>();

    constructor(
        private readonly shared: SharedUniforms,
        private readonly anisotropy: number,
    ) {}

    /** Generates every texture and material, yielding a frame between them so progress can be shown. */
    async build(onProgress: (fraction: number) => void): Promise<void> {
        const keys = typedKeys(materialCatalog);
        for (const [index, key] of keys.entries()) {
            this.materials.set(key, this.create(materialCatalog[key]));
            onProgress((index + 1) / keys.length);
            await nextFrame();
        }
    }

    get(key: MaterialKey): Material {
        const material = this.materials.get(key);
        if (!material) throw new Error(`Material ${key} is not built yet`);
        return material;
    }

    roleOf(key: MaterialKey): MaterialRole {
        const spec: MaterialSpec = materialCatalog[key];
        switch (spec.kind) {
            case 'standard':
                return { castShadow: spec.castShadow ?? true, reflective: !!spec.reflection };
            case 'water':
                return { castShadow: false, reflective: true };
            default:
                return { castShadow: false, reflective: false };
        }
    }

    /** The material for a batch slot. An animated slot gets a fresh instance, returned as `animated` too. */
    instantiate(slot: BatchSlot, seed: number): { material: Material; animated?: AnimatedMaterial } {
        const shared = this.get(slot.material);
        if (!slot.animation || !(shared instanceof MeshBasicMaterial)) return { material: shared };

        const material = shared.clone();
        return { material, animated: { material, baseColor: material.color.clone(), seed } };
    }

    private create(spec: MaterialSpec): Material {
        switch (spec.kind) {
            case 'standard':
                return this.createStandard(spec);
            case 'emissive':
                return this.createEmissive(spec);
            case 'glass':
                return createGlass(spec);
            case 'water':
                return createWaterMaterial(spec, this.shared);
        }
    }

    private createStandard(spec: StandardSpec): MeshStandardMaterial {
        const textures = withAnisotropy(spec.textures?.(), this.anisotropy);
        const material = new MeshStandardMaterial({
            color: spec.color ?? 0xffffff,
            roughness: spec.roughness ?? 1,
            metalness: spec.metalness ?? 0,
            map: textures?.map ?? null,
            normalMap: textures?.normalMap ?? null,
            roughnessMap: textures?.roughnessMap ?? null,
        });
        if (textures?.normalMap) material.normalScale = new Vector2(spec.normalScale ?? 1, spec.normalScale ?? 1);
        patchSurface(material, spec, this.shared);
        return material;
    }

    private createEmissive(spec: EmissiveSpec): MeshBasicMaterial {
        const map: Texture | null = withAnisotropy(spec.textures?.(), this.anisotropy)?.map ?? null;
        return new MeshBasicMaterial({ color: new Color(spec.color).multiplyScalar(spec.luminance), map });
    }
}

const createGlass = (spec: GlassSpec) =>
    new MeshStandardMaterial({
        color: spec.color,
        roughness: 0.05,
        metalness: 0,
        transparent: true,
        opacity: spec.opacity,
        depthWrite: false,
        side: DoubleSide,
    });
