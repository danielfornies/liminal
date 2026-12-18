import { type MaterialSpec, recipe } from '../materialSpec';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { glow, grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    megaConcrete: recipe(() => boardFormedConcreteTexture({ seed: 111, color: hex('#5f605e'), boards: 3 })),
    megaPanel: tiles({
        seed: 112,
        size: 512,
        columns: 2,
        rows: 3,
        swatches: swatches(['#5a5c5d', 4], ['#525455', 3], ['#636564', 2], ['#4a4b4b', 1]),
        groutWidth: 0.018,
        bevelWidth: 0.01,
        grout: grout('#202122', 0.95),
        roughnessRange: [0.72, 0.92],
        brightnessJitter: 0.12,
        grime: 0.8,
    }),
    megaFloor: tiles({
        seed: 113,
        size: 512,
        columns: 4,
        swatches: swatches(['#474949', 4], ['#3f4141', 3], ['#505251', 2]),
        groutWidth: 0.025,
        bevelWidth: 0.015,
        grout: grout('#1a1b1b', 0.95),
        roughnessRange: [0.55, 0.85],
        brightnessJitter: 0.1,
        grime: 0.7,
    }),
};

/**
 * The endless megastructure: cast panels the size of houses, dark slab floors, grating catwalks and the
 * cables that hang through all of it.
 */
export const megastructureMaterials = {
    megaConcrete: { kind: 'standard', textures: textures.megaConcrete, repeatMeters: [4, 3.6] },
    megaPanel: { kind: 'standard', textures: textures.megaPanel, repeatMeters: [4, 6] },
    megaFloor: { kind: 'standard', textures: textures.megaFloor, repeatMeters: [4, 4], reflection: { intensity: 0.2 } },
    grating: plain('#2a2c2d', 0.55, 0.75),
    cable: plain('#151617', 0.7),
    /** The cold white of a light no one maintains, deep in the structure. */
    coldLight: glow('#d8ecff', 6),
} as const satisfies Record<string, MaterialSpec>;
