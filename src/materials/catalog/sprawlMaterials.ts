import { type MaterialSpec, recipe } from '../materialSpec';
import {
    cobbleTexture,
    corrugatedTexture,
    herringboneTexture,
    streakedConcreteTexture,
    terrazzoTexture,
} from '../textures/cityTextures';
import { asphaltTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

const textures = {
    blockPaving: laidAt([4, 4], (meters) => asphaltTexture({ seed: 141, color: hex('#46484b'), wetness: 0.8, meters })),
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
    blockConcrete: laidAt([3.5, 3], (meters) =>
        boardFormedConcreteTexture({ seed: 143, color: hex('#3b3e42'), boards: 2, meters }),
    ),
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
    sewerConcrete: laidAt([2.5, 2.5], (meters) =>
        plasterTexture({ seed: 146, color: hex('#4d4f45'), meters, photo: 'concrete' }),
    ),
    blockHerringbone: recipe(() =>
        herringboneTexture({
            seed: 7131,
            colors: [hex('#3c3e44'), hex('#34363c'), hex('#444850')],
            joint: hex('#0c0d10'),
        }),
    ),
    blockTerrazzo: recipe(() =>
        terrazzoTexture({
            seed: 7132,
            base: hex('#2a2d33'),
            chips: [hex('#5a8a96'), hex('#8aa0a8'), hex('#a06a8a'), hex('#d0c8a8')],
            density: 0.4,
        }),
    ),
    blockCorrugated: recipe(() => corrugatedTexture({ seed: 7133, color: hex('#4a5258'), rust: 0.5, ridges: 14 })),
    blockStreaked: recipe(() =>
        streakedConcreteTexture({ seed: 7134, color: hex('#4a4d52'), stain: hex('#07080a'), amount: 1, joints: 2 }),
    ),
    sewerCobble: laidAt([2.5, 2.5], (meters) =>
        cobbleTexture({ seed: 7135, color: hex('#3c3d36'), stones: 10, wetness: 0.9, moss: 0.9, meters }),
    ),
    sewerSlab: recipe(() =>
        streakedConcreteTexture({ seed: 7136, color: hex('#5a5c52'), stain: hex('#1a1d12'), amount: 0.9, joints: 4 }),
    ),
    sewerCorrugated: recipe(() => corrugatedTexture({ seed: 7137, color: hex('#3c4a3c'), rust: 0.8, ridges: 10 })),
    sewerWhiteTile: tiles({
        seed: 7138,
        columns: 8,
        rows: 12,
        swatches: swatches(['#a4a89a', 5], ['#989c8c', 4], ['#b0b4a6', 2]),
        groutWidth: 0.06,
        bevelWidth: 0.07,
        grout: grout('#2a2c22', 0.85),
        roughnessRange: [0.08, 0.35],
        grime: 0.95,
    }),
    sewerGreenTile: tiles({
        seed: 7139,
        columns: 10,
        rows: 10,
        swatches: swatches(['#3a5a42', 4], ['#33503a', 3], ['#456a4e', 2]),
        groutWidth: 0.06,
        bevelWidth: 0.08,
        grout: grout('#161b15', 0.8),
        roughnessRange: [0.08, 0.3],
        grime: 0.9,
    }),
    sewerBrickPale: tiles({
        seed: 7140,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#6a5a44', 5], ['#5e4f3a', 4], ['#76664c', 2], ['#4a4030', 2]),
        groutWidth: 0.1,
        bevelWidth: 0.05,
        grout: grout('#2e2c22', 0.9),
        roughnessRange: [0.4, 0.85],
        grime: 0.9,
    }),
    blockPanelBlue: tiles({
        seed: 7141,
        size: 512,
        columns: 2,
        rows: 4,
        swatches: swatches(['#2a3a4a', 4], ['#243444', 3], ['#324454', 2]),
        groutWidth: 0.02,
        bevelWidth: 0.012,
        grout: grout('#0c1014', 0.95),
        roughnessRange: [0.4, 0.8],
        brightnessJitter: 0.12,
        grime: 0.9,
    }),
};

/**
 * The rain-soaked megacity: paving that never dries, concrete blocks the size of districts, and the
 * brick sewers running beneath it all, slick with what the rain washes down.
 */
export const sprawlMaterials = {
    blockPaving: {
        kind: 'standard',
        ...textures.blockPaving,
        reflection: { intensity: 1 },
        normalScale: 0.6,
        puddles: true,
        standingWater: 0.5,
    },
    blockPanel: { kind: 'standard', textures: textures.blockPanel, repeatMeters: [3, 6] },
    blockConcrete: {
        kind: 'standard',
        ...textures.blockConcrete,
        patches: { cover: 0.09, meters: 1.3, amount: 0.35 },
    },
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
        ...textures.sewerConcrete,
        patches: { cover: 0.07, meters: 0.8, amount: 0.93 },
        reflection: { intensity: 0.45 },
    },
    blockHerringbone: {
        kind: 'standard',
        textures: textures.blockHerringbone,
        repeatMeters: [3, 3],
        reflection: { intensity: 1 },
        normalScale: 0.9,
        puddles: true,
        footstep: 'concrete',
    },
    blockTerrazzo: {
        kind: 'standard',
        textures: textures.blockTerrazzo,
        repeatMeters: [2.5, 2.5],
        reflection: { intensity: 1 },
        puddles: true,
        footstep: 'tile',
    },
    blockCorrugated: { kind: 'standard', textures: textures.blockCorrugated, repeatMeters: [2, 2], metalness: 0.4 },
    blockStreaked: { kind: 'standard', textures: textures.blockStreaked, repeatMeters: [3.5, 4.5] },
    blockPanelBlue: { kind: 'standard', textures: textures.blockPanelBlue, repeatMeters: [3, 6] },
    sewerCobble: {
        kind: 'standard',
        ...textures.sewerCobble,
        reflection: { intensity: 0.7 },
        normalScale: 1.3,
        footstep: 'concrete',
    },
    sewerSlab: {
        kind: 'standard',
        textures: textures.sewerSlab,
        repeatMeters: [3, 3],
        reflection: { intensity: 0.5 },
        footstep: 'concrete',
    },
    sewerCorrugated: { kind: 'standard', textures: textures.sewerCorrugated, repeatMeters: [1.6, 1.6], metalness: 0.4 },
    sewerWhiteTile: {
        kind: 'standard',
        textures: textures.sewerWhiteTile,
        repeatMeters: [0.8, 1.2],
        condensation: 0.4,
    },
    sewerGreenTile: {
        kind: 'standard',
        textures: textures.sewerGreenTile,
        repeatMeters: [0.8, 0.8],
        condensation: 0.5,
    },
    sewerBrickPale: { kind: 'standard', textures: textures.sewerBrickPale, repeatMeters: [1, 1.2], normalScale: 1.2 },
    /** Noodle-bar curtains, lamps and enamel signs in the colours of the lanes under the blocks. */
    norenIndigo: { ...plain('#1e2c4a', 0.85), translucency: { color: '#6a8aff', wrap: 0.4 } },
    norenCrimson: { ...plain('#6a1c28', 0.85), translucency: { color: '#ff6a6a', wrap: 0.4 } },
    paperLantern: glow('#ff9a4a', 2.4),
    hydroponicLight: glow('#d070ff', 2.6),
    hydroponicLeaf: { ...plain('#2f6a34', 0.7), translucency: { color: '#b0ff70', wrap: 0.5 } },
    machineWhite: plain('#c4c8c8', 0.35, 0.1),
    machineBlue: plain('#2a4a7a', 0.4, 0.1),
    /** A dead tree's bark, black with rain. */
    deadWood: plain('#241c16', 0.9),
    /** Sewage: murky, brown-green, the bottom never seen. */
    sewerWater: { kind: 'water', color: '#2e3522', clarity: 0.12, sky: '#2b2f20' },
    /** The same where it has risen to the waist, darker for being deep. */
    floodedSewage: {
        kind: 'water',
        color: '#12150b',
        clarity: -0.8,
        sky: '#0f110a',
        mirrorsRoom: true,
        film: { scum: '#7d7550', silt: '#33321c', amount: 0.85 },
    },
    /** The amber of a work lamp on a sewer wall. */
    sewerLamp: glow('#ffb45e', 5),
    /** Holographic adverts and the haze of light round a sign, in colours no daylight has. */
    holoCyan: glow('#12c9ee', 1.7),
    holoMagenta: glow('#ff1f9c', 1.7),
    holoAmber: glow('#ff8f1f', 1.8),
    /** The insides of small shops, seen through their glass: dimmer than the signs over them. */
    shopRose: glow('#e0205f', 0.42),
    shopTeal: glow('#0f9c92', 0.42),
    shopAmber: glow('#e8741c', 0.55),
    shopViolet: glow('#4a22d0', 0.5),
    shopIce: glow('#6fa9cf', 0.5),
    holoHaze: { kind: 'volume', color: '#3fd8ff', intensity: 0.12 },
    /** A sheet of rainwater on the paving: almost black, and a near-perfect mirror. */
    puddle: { kind: 'standard', color: '#06090d', roughness: 0.03, metalness: 0, reflection: { intensity: 1.8 } },
    /** A thin film of water on a floor that shows through it, as wet feet and dripping towels leave. */
    wetFilm: { kind: 'glass', color: '#16201f', opacity: 0.26, footstep: 'water' },
    /** Vapour breathing out of a vent, lit from the street's neon. */
    steamPlume: { kind: 'volume', color: '#a9c4d2', intensity: 0.1 },
    /** Pale street light falling down a manhole into the dark. */
    streetBeam: { kind: 'volume', color: '#a8c8e0', intensity: 0.3, daylight: true },
    /** Cold light through the high grilles of a cistern. */
    cisternBeam: { kind: 'volume', color: '#b8d4f0', intensity: 0.26, daylight: true },
    /** The pale glow of the city seen through a street grating from below. */
    streetGlow: glow('#a8c4da', 1.2),
    /** Water falling from an outflow pipe or over a weir. */
    sewerFall: { kind: 'falls', color: '#c4cbb4', opacity: 0.85 },
    /** Clean water falling a long way in a bath house, pale blue against the light. */
    bathFall: { kind: 'falls', color: '#cfeaf0', opacity: 0.8 },
    /** A river coming over a cliff, broken white by the drop. */
    riverFall: { kind: 'falls', color: '#c4ebfb', opacity: 1, whiteness: 3 },
    /** Clean water falling from a shower or a tap. */
    tapFall: { kind: 'falls', color: '#dcebf2', opacity: 0.6 },
    /** Stained plastic sheeting over a stall, lit from under. */
    stallAwning: { ...plain('#6f2a2a', 0.6), translucency: { color: '#ff8a5c', wrap: 0.5 } },
} as const satisfies Record<string, MaterialSpec>;
