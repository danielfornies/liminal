import { type MaterialSpec, recipe } from '../materialSpec';
import { grassTexture, gravelTexture, sandTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { hex } from './helpers';

const textures = {
    sand: recipe(() => sandTexture({ seed: 71, color: hex('#d8b98a') })),
    grass: recipe(() => grassTexture({ seed: 72, color: hex('#5c7a3a'), dryness: 0.45 })),
    gravel: recipe(() => gravelTexture({ seed: 73, color: hex('#7d776c') })),
    sandstone: recipe(() => plasterTexture({ seed: 74, color: hex('#c79f72'), stain: 0.22 })),
    panelConcrete: recipe(() => boardFormedConcreteTexture({ seed: 75, color: hex('#a7a49b'), boards: 2 })),
};

/** Sand, grass and gravel under an open sky, and the walls that rise out of them. */
export const outdoorMaterials = {
    sand: { kind: 'standard', textures: textures.sand, repeatMeters: [3, 3] },
    grass: { kind: 'standard', textures: textures.grass, repeatMeters: [2.5, 2.5] },
    gravel: { kind: 'standard', textures: textures.gravel, repeatMeters: [2, 2] },
    sandstone: { kind: 'standard', textures: textures.sandstone, repeatMeters: [3, 3] },
    panelConcrete: { kind: 'standard', textures: textures.panelConcrete, repeatMeters: [3.2, 2.8] },
} as const satisfies Record<string, MaterialSpec>;
