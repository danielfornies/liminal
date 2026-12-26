import { type MaterialKey, materialCatalog } from './materialCatalog';
import type { MaterialSpec, StandardSpec } from './materialSpec';

/**
 * Materials that differ only in a few numbers, which a chunk therefore draws together, each corner naming its
 * colours in the {@link PaintTable}: flat lit `surface`s, flat unlit `glow`s, the glowing `air` of beams, and `flame`s.
 */
export type PaintKind = 'surface' | 'glow' | 'air' | 'flame';

/** What a flat surface may say and still be told by its row of the table alone. */
const flatFields: ReadonlySet<string> = new Set<keyof StandardSpec>([
    'kind',
    'color',
    'roughness',
    'metalness',
    'grime',
    'footstep',
]);

/** Which of the paints a material is, or nothing where it has a texture or a feature of its own. */
export const paintKindOf = (key: MaterialKey): PaintKind | undefined => {
    const spec: MaterialSpec = materialCatalog[key];
    switch (spec.kind) {
        case 'standard':
            return Object.keys(spec).every((field) => flatFields.has(field)) ? 'surface' : undefined;
        case 'emissive':
            return spec.textures || spec.fan || spec.lava || spec.ontoBedroom ? undefined : 'glow';
        case 'volume':
            return 'air';
        case 'flame':
            return 'flame';
        default:
            return undefined;
    }
};
