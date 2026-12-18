import { type MaterialSpec, recipe } from '../materialSpec';
import { grassTexture, gravelTexture, leafLitterTexture, sandTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { barkTexture, plasterTexture } from '../textures/surfaceTextures';
import { grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    sand: recipe(() => sandTexture({ seed: 71, color: hex('#d8b98a') })),
    grass: recipe(() => grassTexture({ seed: 72, color: hex('#5c7a3a'), dryness: 0.45 })),
    gravel: recipe(() => gravelTexture({ seed: 73, color: hex('#7d776c') })),
    sandstone: recipe(() => plasterTexture({ seed: 74, color: hex('#c79f72'), stain: 0.22 })),
    panelConcrete: recipe(() => boardFormedConcreteTexture({ seed: 75, color: hex('#a7a49b'), boards: 2 })),
    forestFloor: recipe(() => leafLitterTexture({ seed: 76, color: hex('#4a3a26') })),
    bark: recipe(() => barkTexture({ seed: 77, color: hex('#3b3128') })),
    mossStone: tiles({
        seed: 78,
        size: 512,
        columns: 3,
        rows: 5,
        staggered: true,
        swatches: swatches(['#4b5040', 4], ['#3f4537', 3], ['#565a48', 2], ['#33382c', 2]),
        groutWidth: 0.1,
        bevelWidth: 0.12,
        grout: grout('#1c2117', 0.95),
        roughnessRange: [0.8, 0.97],
        brightnessJitter: 0.2,
        grime: 0.85,
    }),
    forestThicket: recipe(() => plasterTexture({ seed: 79, color: hex('#2a3322'), stain: 0.6 })),
};

/** Sand, grass, gravel and leaf litter under an open sky, the walls that rise out of them, and the woods. */
export const outdoorMaterials = {
    sand: { kind: 'standard', textures: textures.sand, repeatMeters: [3, 3] },
    grass: { kind: 'standard', textures: textures.grass, repeatMeters: [2.5, 2.5] },
    gravel: { kind: 'standard', textures: textures.gravel, repeatMeters: [2, 2] },
    sandstone: { kind: 'standard', textures: textures.sandstone, repeatMeters: [3, 3] },
    panelConcrete: { kind: 'standard', textures: textures.panelConcrete, repeatMeters: [3.2, 2.8] },
    forestFloor: { kind: 'standard', textures: textures.forestFloor, repeatMeters: [2.6, 2.6] },
    bark: { kind: 'standard', textures: textures.bark, repeatMeters: [1.2, 2.4] },
    /** An old dry-stone wall gone green, where the woods are walled in. */
    mossStone: { kind: 'standard', textures: textures.mossStone, repeatMeters: [2.4, 1.6] },
    /** Undergrowth too dense to see into, where a wall of the woods rises. */
    forestThicket: { kind: 'standard', textures: textures.forestThicket, repeatMeters: [4, 4] },
    /** Needles and leaves high in the dark canopy, and the ferns under it. */
    foliageDark: { ...plain('#1e2a19', 0.85), sway: 0.12 },
    foliageOlive: { ...plain('#2f3a1f', 0.85), sway: 0.12 },
    fern: { ...plain('#2c4223', 0.7), sway: 0.06 },
    deadwood: plain('#4a4238', 0.95),
    /** A pale toadstool cap, the only bright thing on the forest floor. */
    toadstool: plain('#c9bfa6', 0.55),
} as const satisfies Record<string, MaterialSpec>;
