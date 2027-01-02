import { type MaterialSpec, recipe } from '../materialSpec';
import {
    conveyorBeltTexture,
    diamondPlateTexture,
    flutedConcreteTexture,
    hazardStripeTexture,
    rivetedPlateTexture,
    slatFloorTexture,
    veiledWindowTexture,
    waterStainedConcreteTexture,
} from '../textures/megaTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

const textures = {
    veiledWindow: recipe(() => veiledWindowTexture(421)),
    megaFluted: recipe(() => flutedConcreteTexture({ seed: 411, color: hex('#62635f') })),
    megaStained: recipe(() => waterStainedConcreteTexture({ seed: 412, color: hex('#5c5d5a'), stain: hex('#3c4a42') })),
    megaPlate: recipe(() => diamondPlateTexture({ seed: 413, color: hex('#55595b') })),
    megaRivetedPlate: recipe(() => rivetedPlateTexture({ seed: 414, color: hex('#4f5355'), rust: hex('#6b4a33') })),
    megaHazard: recipe(() => hazardStripeTexture({ seed: 415, base: hex('#262626'), stripe: hex('#a88a28') })),
    megaBelt: recipe(() => conveyorBeltTexture({ seed: 416, color: hex('#2b2c2c') })),
    megaSlats: recipe(() => slatFloorTexture({ seed: 417, color: hex('#6b5f50') })),
    megaPaleConcrete: laidAt([4, 3.6], (meters) =>
        boardFormedConcreteTexture({ seed: 418, color: hex('#9a9a94'), boards: 5, meters }),
    ),
    megaPaleFloor: tiles({
        seed: 419,
        size: 512,
        columns: 3,
        swatches: swatches(['#a7a7a0', 4], ['#9b9b95', 3], ['#b0b0a8', 2]),
        groutWidth: 0.02,
        bevelWidth: 0.012,
        grout: grout('#5d5e5a', 0.9),
        roughnessRange: [0.4, 0.7],
        brightnessJitter: 0.08,
        grime: 0.5,
    }),
    megaGreenTile: tiles({
        seed: 420,
        size: 512,
        columns: 6,
        rows: 6,
        swatches: swatches(['#58705f', 4], ['#4f6657', 3], ['#647c69', 2], ['#46594d', 1]),
        groutWidth: 0.02,
        bevelWidth: 0.02,
        grout: grout('#2f3a33', 0.9),
        roughnessRange: [0.18, 0.4],
        brightnessJitter: 0.1,
        grime: 0.6,
    }),
    megaConcrete: laidAt([4, 3.6], (meters) =>
        boardFormedConcreteTexture({ seed: 111, color: hex('#5f605e'), boards: 3, meters }),
    ),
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
    megaConcrete: {
        kind: 'standard',
        ...textures.megaConcrete,
        patches: { cover: 0.09, meters: 1.5, amount: 0.35 },
    },
    megaPanel: { kind: 'standard', textures: textures.megaPanel, repeatMeters: [4, 6] },
    megaFloor: { kind: 'standard', textures: textures.megaFloor, repeatMeters: [4, 4], reflection: { intensity: 0.2 } },
    megaFluted: { kind: 'standard', textures: textures.megaFluted, repeatMeters: [4, 4] },
    megaStained: { kind: 'standard', textures: textures.megaStained, repeatMeters: [5, 5] },
    megaPlate: {
        kind: 'standard',
        textures: textures.megaPlate,
        repeatMeters: [2, 2],
        footstep: 'metal',
        reflection: { intensity: 0.3 },
    },
    megaRivetedPlate: { kind: 'standard', textures: textures.megaRivetedPlate, repeatMeters: [4, 6] },
    megaHazard: { kind: 'standard', textures: textures.megaHazard, repeatMeters: [3, 3], footstep: 'concrete' },
    megaBelt: { kind: 'standard', textures: textures.megaBelt, repeatMeters: [1.2, 1.2], footstep: 'metal' },
    megaSlats: { kind: 'standard', textures: textures.megaSlats, repeatMeters: [2, 2], footstep: 'wood' },
    megaPaleConcrete: {
        kind: 'standard',
        ...textures.megaPaleConcrete,
        patches: { cover: 0.09, meters: 1.5, amount: 0.35 },
    },
    megaPaleFloor: {
        kind: 'standard',
        textures: textures.megaPaleFloor,
        repeatMeters: [4, 4],
        footstep: 'concrete',
        reflection: { intensity: 0.3 },
    },
    megaGreenTile: { kind: 'standard', textures: textures.megaGreenTile, repeatMeters: [3, 3], footstep: 'tile' },
    grating: plain('#2a2c2d', 0.55, 0.75),
    /** Where a hall has no wall, and the structure goes on without end. */
    endlessView: { kind: 'beyond', color: '#3c464d' },
    cable: plain('#151617', 0.7),
    /** The cold white of a light no one maintains, deep in the structure. */
    coldLight: glow('#d8ecff', 6),
    /** A block of light as big as a seat, dim enough to stand beside. */
    whiteBlock: glow('#e6f1f2', 2.4),
    /** Dressed stone paler than the cast concrete, for the rings of great arches. */
    megaStone: plain('#7f8282', 0.8),
    /** A window cell that someone, somewhere, still lights. */
    paleWindow: glow('#dce8ee', 1.5),
    /** Translucent glass with a cold lamp somewhere behind it, blinds and curtains half drawn. */
    veiledPale: {
        kind: 'emissive',
        color: '#d3e4ee',
        luminance: 1.6,
        textures: textures.veiledWindow,
        repeatMeters: [5, 5],
    },
    /** The same glass where someone lives: lamplight. */
    veiledWarm: {
        kind: 'emissive',
        color: '#ffb871',
        luminance: 1.6,
        textures: textures.veiledWindow,
        repeatMeters: [5, 5],
    },
    /** The red lamp at the tip of a mast. */
    beaconRed: glow('#ff2a1c', 7),
    /** The pale glow at the bottom of a chasm, haze lit from below by something unseen. */
    chasmGlow: glow('#cfe2ea', 3.4),
    /**
     * A seam of cold light cut into the concrete, along a parapet, a stair's cheek or up a pylon, by
     * builders who no longer need to see.
     */
    lightSeam: glow('#b9e2ff', 4),
    /** A sign burning red over a door no one is meant to reach. */
    warningRed: glow('#ff4128', 5),
    /** A strip of daylight at the end of a tunnel that has no other reason to be lit. */
    stripLight: glow('#e8f3f8', 6),
    /** Cold light falling the whole height of a hall onto a patch of floor. */
    wellPatch: glow('#e4f0f5', 1.3),
    /** The column of pale air under an opening in a far roof. */
    wellShaft: { kind: 'volume', color: '#d9e9f1', intensity: 0.34 },
} as const satisfies Record<string, MaterialSpec>;
