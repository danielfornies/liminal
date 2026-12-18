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
    /** Dressed stone paler than the cast concrete, for the rings of great arches. */
    megaStone: plain('#7f8282', 0.8),
    /** A window cell that someone, somewhere, still lights. */
    paleWindow: glow('#dce8ee', 1.5),
    /** The pale glow at the bottom of a chasm, haze lit from below by something unseen. */
    chasmGlow: glow('#cfe2ea', 3.4),
    /** A strip of daylight at the end of a tunnel that has no other reason to be lit. */
    stripLight: glow('#e8f3f8', 6),
    /** Cold light falling the whole height of a hall onto a patch of floor. */
    wellPatch: glow('#e4f0f5', 1.3),
    /** The column of pale air under an opening in a far roof. */
    wellShaft: { kind: 'volume', color: '#d9e9f1', intensity: 0.34 },
} as const satisfies Record<string, MaterialSpec>;
