import {
    Color,
    DoubleSide,
    type Material,
    MeshBasicMaterial,
    MeshPhysicalMaterial,
    MeshStandardMaterial,
    Vector2,
} from 'three';
import type { BatchSlot } from '../construction/MeshBatcher';
import { isAnimated } from '../shared/lightBehavior';
import { typedKeys } from '../shared/objects';
import type { Beam } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { LightBehavior } from '../types/lights';
import { createBeamMaterial } from './beamMaterial';
import { type MaterialKey, materialCatalog } from './materialCatalog';
import type { EmissiveSpec, GlassSpec, MaterialSpec, StandardSpec } from './materialSpec';
import type { SharedUniforms } from './sharedUniforms';
import { patchSurface, patchUnlitFog } from './surfaceShader';
import { type GpuTextures, toGpuTextures } from './textures/gpuTextures';
import { TextureBaker } from './textures/TextureBaker';
import { createVolumeMaterial } from './volumeMaterial';
import { createWaterMaterial } from './waterMaterial';

/**
 * A material instance whose light changes over time, owned by one chunk and disposed of with it.
 * `apply` sets its brightness factor and colour, as {@link lightLevel} and {@link lightColor} give them.
 */
export type AnimatedMaterial = {
    material: Material;
    behavior: LightBehavior;
    seed: number;
    /** The material's own colour, as an sRGB hex. */
    color: number;
    apply: (level: number, color: number) => void;
};

/** How a material's meshes take part in rendering. `air` is glowing air, not a surface. */
export type MaterialRole = { castShadow: boolean; reflective: boolean; air: boolean };

type DaylightMaterial = { material: MeshBasicMaterial; base: Color };

/** Builds every catalogue material once and hands them out by key. */
export class MaterialLibrary {
    private readonly materials = new Map<MaterialKey, Material>();
    private readonly textures = new Map<unknown, GpuTextures>();
    private readonly daylightMaterials: DaylightMaterial[] = [];

    constructor(
        private readonly shared: SharedUniforms,
        private readonly anisotropy: number,
    ) {}

    /** Generates every texture on worker threads, then every material, reporting progress from 0 to 1. */
    async build(onProgress: (fraction: number) => void): Promise<void> {
        const keys = typedKeys(materialCatalog);
        const textureKeys = TextureBaker.distinctTextureKeys(keys);
        const baker = new TextureBaker();
        let done = 0;
        try {
            await Promise.all(
                textureKeys.map(async (key) => {
                    const set = await baker.bake(key);
                    if (set) this.textures.set(TextureBaker.recipeOf(key), toGpuTextures(set, this.anisotropy));
                    onProgress(++done / textureKeys.length);
                }),
            );
        } finally {
            baker.dispose();
        }
        for (const key of keys) this.materials.set(key, this.create(key));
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
                return { castShadow: spec.castShadow ?? true, reflective: !!spec.reflection, air: false };
            case 'water':
                return { castShadow: false, reflective: true, air: false };
            default:
                return { castShadow: false, reflective: false, air: spec.kind === 'volume' };
        }
    }

    /** Dims daylight surfaces, such as skylights and windows, to `level` of their full glow. */
    setDaylight(level: number): void {
        for (const { material, base } of this.daylightMaterials) material.color.copy(base).multiplyScalar(level);
    }

    /** The material for a batch slot. An animated slot gets a fresh instance, returned as `animated` too. */
    instantiate(slot: BatchSlot, seed: number): { material: Material; animated?: AnimatedMaterial } {
        const behavior = slot.animation;
        const spec: MaterialSpec = materialCatalog[slot.material];
        if (!behavior || !isAnimated(behavior)) return { material: this.get(slot.material) };

        if (spec.kind === 'emissive') {
            const material = this.createEmissive(spec);
            const brightness = spec.luminance;
            const apply = (level: number, color: number) =>
                material.color.setHex(color).multiplyScalar(brightness * level);
            return { material, animated: { material, behavior, seed, color: new Color(spec.color).getHex(), apply } };
        }
        if (spec.kind === 'volume') {
            const material = createVolumeMaterial(spec, this.shared);
            const apply = (level: number, color: number) =>
                material.uniforms.u_color.value.setHex(color).multiplyScalar(spec.intensity * level);
            return { material, animated: { material, behavior, seed, color: new Color(spec.color).getHex(), apply } };
        }
        return { material: this.get(slot.material) };
    }

    /** A material for one beam of light, which knows the box it fills. `origin` is its chunk's world corner. */
    createBeam(beam: Beam, origin: Vec2): Material {
        const spec: MaterialSpec = materialCatalog[beam.material];
        if (spec.kind !== 'volume') throw new Error(`Beam material ${beam.material} is not a volume`);
        return createBeamMaterial(spec, this.shared, beam, origin);
    }

    private create(key: MaterialKey): Material {
        const spec: MaterialSpec = materialCatalog[key];
        switch (spec.kind) {
            case 'standard':
                return this.createStandard(spec);
            case 'emissive':
                return this.registerDaylight(spec, this.createEmissive(spec));
            case 'glass': {
                const glass = createGlass(spec);
                patchSurface(glass, { kind: 'standard' }, this.shared);
                return glass;
            }
            case 'water':
                return createWaterMaterial(spec, this.shared);
            case 'volume':
                return createVolumeMaterial(spec, this.shared);
        }
    }

    private texturesOf(spec: StandardSpec | EmissiveSpec): GpuTextures | undefined {
        return spec.textures && this.textures.get(spec.textures);
    }

    private createStandard(spec: StandardSpec): MeshStandardMaterial {
        const textures = this.texturesOf(spec);
        const parameters = {
            color: spec.color ?? 0xffffff,
            roughness: spec.roughness ?? 1,
            metalness: spec.metalness ?? 0,
            map: textures?.map ?? null,
            normalMap: textures?.normalMap ?? null,
            roughnessMap: textures?.roughnessMap ?? null,
        };
        const material = spec.clearcoat
            ? new MeshPhysicalMaterial({
                  ...parameters,
                  clearcoat: spec.clearcoat.amount,
                  clearcoatRoughness: spec.clearcoat.roughness,
              })
            : new MeshStandardMaterial(parameters);
        if (textures?.normalMap) material.normalScale = new Vector2(spec.normalScale ?? 1, spec.normalScale ?? 1);
        if (spec.cutout) {
            material.alphaTest = 0.5;
            material.side = DoubleSide;
            material.alphaToCoverage = true;
        }
        patchSurface(material, spec, this.shared);
        return material;
    }

    private createEmissive(spec: EmissiveSpec): MeshBasicMaterial {
        const map = this.texturesOf(spec)?.map ?? null;
        const material = new MeshBasicMaterial({ color: new Color(spec.color).multiplyScalar(spec.luminance), map });
        patchUnlitFog(material, this.shared, spec.fan);
        return material;
    }

    private registerDaylight(spec: EmissiveSpec, material: MeshBasicMaterial): MeshBasicMaterial {
        if (spec.daylight) this.daylightMaterials.push({ material, base: material.color.clone() });
        return material;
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
