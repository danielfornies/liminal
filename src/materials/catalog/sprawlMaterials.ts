import { type MaterialSpec, recipe } from '../materialSpec';
import { asphaltTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { glow, grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    blockPaving: recipe(() => asphaltTexture({ seed: 141, color: hex('#46484b'), wetness: 0.8 })),
    blockPanel: tiles({
        seed: 142,
        size: 512,
        columns: 2,
        rows: 4,
        swatches: swatches(['#3a3d40', 4], ['#34373a', 3], ['#41444a', 2], ['#2c2e30', 2]),
        groutWidth: 0.02,
        bevelWidth: 0.012,
        grout: grout('#141516', 0.95),
        roughnessRange: [0.45, 0.85],
        brightnessJitter: 0.14,
        grime: 0.9,
    }),
    blockConcrete: recipe(() => boardFormedConcreteTexture({ seed: 143, color: hex('#3b3e42'), boards: 2 })),
    sewerBrick: tiles({
        seed: 144,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#4a3a2c', 5], ['#3f3326', 4], ['#55432f', 2], ['#2f2a20', 2]),
        groutWidth: 0.1,
        bevelWidth: 0.05,
        grout: grout('#24231c', 0.9),
        roughnessRange: [0.35, 0.8],
        grime: 0.95,
    }),
    sewerSlime: tiles({
        seed: 145,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#34392a', 5], ['#2c3224', 4], ['#3d4230', 2], ['#23281d', 2]),
        groutWidth: 0.1,
        bevelWidth: 0.05,
        grout: grout('#181c13', 0.8),
        roughnessRange: [0.15, 0.55],
        grime: 1,
    }),
    sewerConcrete: recipe(() => plasterTexture({ seed: 146, color: hex('#4d4f45'), stain: 0.7 })),
};

/**
 * The rain-soaked megacity: paving that never dries, concrete blocks the size of districts, and the
 * brick sewers running beneath it all, slick with what the rain washes down.
 */
export const sprawlMaterials = {
    blockPaving: {
        kind: 'standard',
        textures: textures.blockPaving,
        repeatMeters: [4, 4],
        reflection: { intensity: 1 },
        normalScale: 0.6,
        rainRings: true,
    },
    blockPanel: { kind: 'standard', textures: textures.blockPanel, repeatMeters: [3, 6] },
    blockConcrete: { kind: 'standard', textures: textures.blockConcrete, repeatMeters: [3.5, 3] },
    /** The brick of the old sewers, dark with damp. */
    sewerBrick: { kind: 'standard', textures: textures.sewerBrick, repeatMeters: [1, 1.2], normalScale: 1.2 },
    /** The same brick at the waterline, furred with slime and glistening. */
    sewerSlime: {
        kind: 'standard',
        textures: textures.sewerSlime,
        repeatMeters: [1, 1.2],
        normalScale: 1.1,
        condensation: 0.5,
    },
    sewerConcrete: {
        kind: 'standard',
        textures: textures.sewerConcrete,
        repeatMeters: [2.5, 2.5],
        reflection: { intensity: 0.45 },
    },
    /** A dead tree's bark, black with rain. */
    deadWood: plain('#241c16', 0.9),
    /** Sewage: murky, brown-green, the bottom never seen. */
    sewerWater: { kind: 'water', color: '#2e3522', clarity: 0.12 },
    /** The amber of a work lamp on a sewer wall. */
    sewerLamp: glow('#ffb45e', 5),
    /** Holographic adverts and the haze of light round a sign, in colours no daylight has. */
    holoCyan: glow('#3fe8ff', 3.2),
    holoMagenta: glow('#ff3fbf', 3.2),
    holoAmber: glow('#ffb347', 3),
    holoHaze: { kind: 'volume', color: '#3fd8ff', intensity: 0.12 },
    /** A sheet of rainwater on the paving: almost black, and a near-perfect mirror. */
    puddle: { kind: 'standard', color: '#06090d', roughness: 0.03, metalness: 0, reflection: { intensity: 1.8 } },
    /** Vapour breathing out of a vent, lit from the street's neon. */
    steamPlume: { kind: 'volume', color: '#a9c4d2', intensity: 0.1 },
    /** Pale street light falling down a manhole into the dark. */
    streetBeam: { kind: 'volume', color: '#a8c8e0', intensity: 0.3, daylight: true },
    /** Cold light through the high grilles of a cistern. */
    cisternBeam: { kind: 'volume', color: '#b8d4f0', intensity: 0.26, daylight: true },
    /** The pale glow of the city seen through a street grating from below. */
    streetGlow: glow('#a8c4da', 1.2),
    /** A thin sheet of water falling from an outflow pipe. */
    sewerFall: { kind: 'volume', color: '#8e9a78', intensity: 0.22 },
    /** Stained plastic sheeting over a stall, lit from under. */
    stallAwning: { ...plain('#6f2a2a', 0.6), translucency: { color: '#ff8a5c', wrap: 0.5 } },
} as const satisfies Record<string, MaterialSpec>;
