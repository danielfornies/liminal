import { type MaterialSpec, recipe } from '../materialSpec';
import { ceilingPicturesTexture, paintedDomeTexture } from '../textures/basilicaTextures';
import { giltCoffersTexture, goldMosaicTexture } from '../textures/gildingTextures';
import { courseStoneTexture } from '../textures/grandTextures';
import { damaskTexture } from '../textures/patternTextures';
import { greatGlassTexture, stainedGlassTexture } from '../textures/sacredTextures';
import { marbleTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { leafClusterTexture } from '../textures/wildTextures';
import { plankTexture } from '../textures/woodTextures';
import { glow, grout, hex, laidAt, leafCard, plain, swatches, tiles } from './helpers';

const textures = {
    gothicStone: laidAt([3.2, 2.4], (meters) =>
        courseStoneTexture({ seed: 9401, color: hex('#aaa59a'), courses: 5, meters }),
    ),
    gothicSoot: laidAt([3.2, 2.4], (meters) =>
        courseStoneTexture({ seed: 9402, color: hex('#4d4946'), courses: 5, meters }),
    ),
    gothicVaultSoot: laidAt([3.6, 3], (meters) =>
        courseStoneTexture({ seed: 9402, color: hex('#4d4946'), courses: 5, meters }),
    ),
    gothicRuin: laidAt([3.2, 2.4], (meters) =>
        courseStoneTexture({ seed: 9403, color: hex('#7f7e70'), courses: 4, meters }),
    ),
    gothicVault: laidAt([3.6, 3], (meters) =>
        courseStoneTexture({ seed: 9404, color: hex('#bdb8ac'), courses: 3, meters }),
    ),
    gothicFloor: tiles({
        seed: 9405,
        size: 512,
        columns: 3,
        rows: 3,
        swatches: swatches(['#6b6a70', 4], ['#76747a', 3], ['#5e5d64', 2]),
        groutWidth: 0.012,
        bevelWidth: 0.006,
        grout: grout('#262528', 0.8),
        roughnessRange: [0.25, 0.5],
        brightnessJitter: 0.07,
        grime: 0.14,
    }),
    gothicFloorSoot: tiles({
        seed: 9406,
        size: 512,
        columns: 3,
        rows: 3,
        swatches: swatches(['#2e2c2c', 4], ['#363333', 3], ['#262424', 2]),
        groutWidth: 0.012,
        bevelWidth: 0.006,
        grout: grout('#0e0d0d', 0.9),
        roughnessRange: [0.4, 0.7],
        brightnessJitter: 0.06,
        grime: 0.3,
    }),
    gothicFloorRuin: tiles({
        seed: 9407,
        size: 512,
        columns: 3,
        rows: 3,
        swatches: swatches(['#6a6a5c', 4], ['#58604c', 3], ['#74705e', 2]),
        groutWidth: 0.03,
        bevelWidth: 0.01,
        grout: grout('#2e3424', 0.97),
        roughnessRange: [0.6, 0.85],
        brightnessJitter: 0.12,
        grime: 0.4,
    }),
    ledger: tiles({
        seed: 9408,
        size: 512,
        columns: 1,
        rows: 2,
        swatches: swatches(['#4b4b50', 3], ['#55545a', 2]),
        groutWidth: 0.02,
        bevelWidth: 0.012,
        grout: grout('#1a1a1c', 0.9),
        roughnessRange: [0.3, 0.55],
        brightnessJitter: 0.05,
        grime: 0.3,
    }),
    oakDoor: laidAt([1.2, 1.2], (meters) =>
        plankTexture({ seed: 9409, color: hex('#2f1d10'), boards: 4, gap: 0.05, contrast: 0.2, meters }),
    ),
    pewOak: laidAt([1.8, 1], (meters) =>
        plankTexture({ seed: 9410, color: hex('#4a2c18'), boards: 3, gap: 0.03, contrast: 0.18, meters }),
    ),
    stainedBlue: recipe(() => stainedGlassTexture(9411, { sapphire: 5, ruby: 1.5, amber: 1, clear: 0.4 })),
    stainedRuby: recipe(() => stainedGlassTexture(9412, { ruby: 5, amber: 1.5, violet: 1.5, sapphire: 1 })),
    stainedGreen: recipe(() => stainedGlassTexture(9429, { emerald: 5, clear: 1.4, amber: 1 })),
    stainedPearl: recipe(() => stainedGlassTexture(9430, { clear: 6, amber: 0.5 })),
    stainedAmber: recipe(() => stainedGlassTexture(9413, { amber: 5, emerald: 1.2, ruby: 1.2, clear: 1 })),
    glassEmber: recipe(() => greatGlassTexture(9420, 'ember')),
    glassJewel: recipe(() => greatGlassTexture(9421, 'jewel')),
    glassSunset: recipe(() => greatGlassTexture(9422, 'sunset')),
    glassTide: recipe(() => greatGlassTexture(9423, 'tide')),
    glassPearl: recipe(() => greatGlassTexture(9426, 'pearl')),
    glassNight: recipe(() => greatGlassTexture(9427, 'night')),
    glassVerdant: recipe(() => greatGlassTexture(9428, 'verdant')),
    grownStone: recipe(() => plasterTexture({ seed: 9424, color: hex('#a5835c') })),
    grownStoneAsh: recipe(() => plasterTexture({ seed: 9425, color: hex('#81776f') })),
    spireMarble: recipe(() => marbleTexture({ seed: 9415, base: hex('#f7f2e8'), vein: hex('#dcb860') })),
    spireFloor: recipe(() =>
        marbleTexture({ seed: 9416, base: hex('#f4efe3'), vein: hex('#d6b158'), alternate: hex('#efe0b8'), slabs: 2 }),
    ),
    spireVault: recipe(() => marbleTexture({ seed: 9417, base: hex('#fff6dc'), vein: hex('#f0cf78') })),
    basilicaMarble: recipe(() => marbleTexture({ seed: 9431, base: hex('#e4d3b4'), vein: hex('#b48e5a') })),
    basilicaPorphyry: recipe(() => marbleTexture({ seed: 9432, base: hex('#6e2f2a'), vein: hex('#a86a54') })),
    basilicaVerde: recipe(() => marbleTexture({ seed: 9433, base: hex('#2f5244'), vein: hex('#8fae98') })),
    basilicaFloor: recipe(() =>
        marbleTexture({
            seed: 9434,
            base: hex('#ddcdb0'),
            vein: hex('#a8845a'),
            alternate: hex('#7c3d34'),
            slabs: 2,
        }),
    ),
    basilicaFloorVerde: recipe(() =>
        marbleTexture({
            seed: 9435,
            base: hex('#e2dccb'),
            vein: hex('#8f8a78'),
            alternate: hex('#3c5a4c'),
            slabs: 2,
        }),
    ),
    basilicaLeaf: recipe(() => damaskTexture({ seed: 9440, ground: hex('#b8741a'), ink: hex('#ffc246') })),
    basilicaMosaic: recipe(() => goldMosaicTexture({ seed: 9438, jewel: hex('#8a1c22') })),
    basilicaMosaicVerde: recipe(() => goldMosaicTexture({ seed: 9439, jewel: hex('#1f4a8a') })),
    giltCoffers: recipe(() => giltCoffersTexture({ ground: hex('#6a1418') })),
    giltCoffersBlue: recipe(() => giltCoffersTexture({ ground: hex('#17305e') })),
    ceilingPictures: recipe(() => ceilingPicturesTexture(9436)),
    paintedDome: recipe(() => paintedDomeTexture(9437)),
    leafGold: recipe(() => leafClusterTexture({ seed: 9418, color: hex('#b8861c'), tip: hex('#ffe27a') })),
    blossom: recipe(() => leafClusterTexture({ seed: 9419, color: hex('#e8d6d6'), tip: hex('#ffffff') })),
};

const blossomCard = { ...leafCard, sway: 0.2 };

/**
 * The cathedral's grey stone and coloured glass, and the white stone and gold of the spires. The glass is
 * lit from behind like the panes of `backlitMaterials.ts`, but in jewels, and its light falls coloured.
 */
export const sacredMaterials = {
    /** Pale limestone, its soot-darkened and its ruined weathered kinds, and the vault over them. */
    gothicStone: { kind: 'standard', ...textures.gothicStone, normalScale: 1.1 },
    gothicSoot: { kind: 'standard', ...textures.gothicSoot, normalScale: 1.1 },
    gothicRuin: { kind: 'standard', ...textures.gothicRuin, normalScale: 1.4 },
    gothicVault: { kind: 'standard', ...textures.gothicVault, normalScale: 1 },
    gothicVaultSoot: {
        kind: 'standard',
        ...textures.gothicVaultSoot,
        color: '#8a8480',
        normalScale: 1,
    },
    gothicFloor: {
        kind: 'standard',
        textures: textures.gothicFloor,
        repeatMeters: [3, 3],
        footstep: 'tile',
        reflection: { intensity: 0.3 },
    },
    gothicFloorSoot: {
        kind: 'standard',
        textures: textures.gothicFloorSoot,
        repeatMeters: [3, 3],
        footstep: 'tile',
        reflection: { intensity: 0.12 },
    },
    gothicFloorRuin: { kind: 'standard', textures: textures.gothicFloorRuin, repeatMeters: [3, 3], footstep: 'tile' },
    /** A grave slab let into the floor. */
    /** The pale stone a labyrinth's way is laid in. */
    labyrinthStone: { ...plain('#b9ae98', 0.5), footstep: 'tile' },
    ledger: { kind: 'standard', textures: textures.ledger, repeatMeters: [1.4, 2.4], footstep: 'tile' },
    /** Heavy oak for doors, and the darker oak of pews and stalls. */
    oakDoor: { kind: 'standard', ...textures.oakDoor, footstep: 'wood' },
    pewOak: { kind: 'standard', ...textures.pewOak, footstep: 'wood' },
    wroughtIron: plain('#232326', 0.5, 0.85),
    candleWax: plain('#e9dfc4', 0.6),
    candleFlame: glow('#ffb45a', 7),
    charredWood: plain('#17120f', 0.93),
    /** Coloured glass the day shines through: a blue window, a red one, an amber one, a green one, and one of clear glass. */
    stainedBlue: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 2.2,
        textures: textures.stainedBlue,
        repeatMeters: [1.5, 4],
    },
    stainedRuby: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 2.2,
        textures: textures.stainedRuby,
        repeatMeters: [1.5, 4],
    },
    stainedAmber: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 2.4,
        textures: textures.stainedAmber,
        repeatMeters: [1.5, 4],
    },
    stainedGreen: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 2.2,
        textures: textures.stainedGreen,
        repeatMeters: [1.5, 4],
    },
    stainedPearl: {
        kind: 'emissive',
        color: '#e4ecf4',
        luminance: 1.5,
        textures: textures.stainedPearl,
        repeatMeters: [1.5, 4],
    },
    /** The great windows' glass, each lit from sill to head in the colours of its palette (`shared/windowDesign.ts`). */
    glassEmber: { kind: 'emissive', color: '#ffffff', luminance: 2.3, textures: textures.glassEmber },
    glassJewel: { kind: 'emissive', color: '#ffffff', luminance: 2.3, textures: textures.glassJewel },
    glassSunset: { kind: 'emissive', color: '#ffffff', luminance: 2.3, textures: textures.glassSunset },
    glassTide: { kind: 'emissive', color: '#ffffff', luminance: 2.6, textures: textures.glassTide },
    glassPearl: { kind: 'emissive', color: '#ffffff', luminance: 1.6, textures: textures.glassPearl },
    glassNight: { kind: 'emissive', color: '#ffffff', luminance: 3.4, textures: textures.glassNight },
    glassVerdant: { kind: 'emissive', color: '#ffffff', luminance: 2.3, textures: textures.glassVerdant },
    /** The air the great windows' light falls through; the glass gives it its colour. */
    windowShaft: { kind: 'volume', color: '#ffffff', intensity: 0.54, daylight: true },
    /** Smooth stone that grew rather than was laid: honey-coloured trunks, vaults and the bodies in them, and an ashen kind. */
    grownStone: { kind: 'standard', textures: textures.grownStone, repeatMeters: [2.4, 2.4], roughness: 0.85 },
    grownStoneAsh: { kind: 'standard', textures: textures.grownStoneAsh, repeatMeters: [2.4, 2.4], roughness: 0.85 },
    /** The same stones cut with a saw, so a figure's planes lie flat and only their arrises catch the light. */
    sawnStone: {
        kind: 'standard',
        textures: textures.grownStone,
        repeatMeters: [2.4, 2.4],
        roughness: 0.7,
        normalScale: 0.12,
    },
    sawnStoneAsh: {
        kind: 'standard',
        textures: textures.grownStoneAsh,
        repeatMeters: [2.4, 2.4],
        roughness: 0.7,
        normalScale: 0.12,
    },
    /** The light in the knots of the stone trees and behind the scales of the crown: honey, and leaf green. */
    honeyLight: glow('#ffb040', 5),
    leafLight: glow('#d8f07a', 4),
    /** Coloured light falling from a window through the dusty air onto the floor. */
    shaftBlue: { kind: 'volume', color: '#6a8cff', intensity: 0.3, daylight: true },
    shaftRuby: { kind: 'volume', color: '#ff5a5a', intensity: 0.28, daylight: true },
    shaftAmber: { kind: 'volume', color: '#ffc46a', intensity: 0.3, daylight: true },
    shaftGreen: { kind: 'volume', color: '#a8dc70', intensity: 0.28, daylight: true },
    shaftPearl: { kind: 'volume', color: '#e8eef2', intensity: 0.26, daylight: true },
    /** The basilica's: warm marble, porphyry and serpentine, floors laid in two of them, and paintings on its vaults. */
    basilicaMarble: { kind: 'standard', textures: textures.basilicaMarble, repeatMeters: [3, 3], normalScale: 0.3 },
    basilicaPorphyry: {
        kind: 'standard',
        textures: textures.basilicaPorphyry,
        repeatMeters: [2.2, 2.2],
        footstep: 'tile',
        normalScale: 0.3,
    },
    basilicaVerde: { kind: 'standard', textures: textures.basilicaVerde, repeatMeters: [2.2, 2.2], normalScale: 0.3 },
    basilicaFloor: {
        kind: 'standard',
        textures: textures.basilicaFloor,
        repeatMeters: [2.6, 2.6],
        footstep: 'tile',
        reflection: { intensity: 0.8 },
        normalScale: 0.3,
    },
    basilicaFloorVerde: {
        kind: 'standard',
        textures: textures.basilicaFloorVerde,
        repeatMeters: [2.6, 2.6],
        footstep: 'tile',
        reflection: { intensity: 0.8 },
        normalScale: 0.3,
    },
    /** The gilding of a basilica, deeper and warmer than the palace's. */
    basilicaGold: plain('#ffb93a', 0.2, 1),
    basilicaLeaf: {
        kind: 'standard',
        textures: textures.basilicaLeaf,
        repeatMeters: [1.2, 1.6],
        metalness: 0.6,
        roughness: 0.6,
    },
    /** Walls laid in gold mosaic, scrolls wound through it, and ceilings of gilded coffers, over crimson or over blue. */
    basilicaMosaic: {
        kind: 'standard',
        textures: textures.basilicaMosaic,
        repeatMeters: [3.4, 3.4],
        metalness: 0.7,
        footstep: 'tile',
    },
    basilicaMosaicVerde: {
        kind: 'standard',
        textures: textures.basilicaMosaicVerde,
        repeatMeters: [3.4, 3.4],
        metalness: 0.7,
        footstep: 'tile',
    },
    giltCoffers: { kind: 'standard', textures: textures.giltCoffers, repeatMeters: [3.2, 3.2], metalness: 0.45 },
    giltCoffersBlue: {
        kind: 'standard',
        textures: textures.giltCoffersBlue,
        repeatMeters: [3.2, 3.2],
        metalness: 0.45,
    },
    ceilingPictures: { kind: 'standard', textures: textures.ceilingPictures, repeatMeters: [1, 1], normalScale: 0.4 },
    paintedDome: { kind: 'standard', textures: textures.paintedDome, repeatMeters: [1, 1], normalScale: 0.4 },
    /** White marble shot with gold, the spires' floors and vaults, and the gold that fills every gap. */
    spireMarble: { kind: 'standard', textures: textures.spireMarble, repeatMeters: [2.4, 2.4], normalScale: 0.3 },
    spireFloor: {
        kind: 'standard',
        textures: textures.spireFloor,
        repeatMeters: [3, 3],
        normalScale: 0.3,
        footstep: 'tile',
        reflection: { intensity: 0.7 },
    },
    spireVault: { kind: 'standard', textures: textures.spireVault, repeatMeters: [4, 4], color: '#fff2cc' },
    spireGold: plain('#f5c93c', 0.16, 1),
    spireGoldDeep: plain('#c98f1a', 0.24, 1),
    /** The spires' own light: warm, from no lamp. */
    spireGlow: glow('#ffe39a', 5),
    spireLight: { kind: 'volume', color: '#ffd77a', intensity: 0.34 },
    spireShaft: { kind: 'volume', color: '#ffe9ae', intensity: 0.3, daylight: true },
    spireWater: { kind: 'water', color: '#d9b04a', clarity: 0.6 },
    spireCloud: glow('#fff1cf', 3.2),
    /** The leaves of the golden trees and the white blossom of the terraces, with their dark hearts. */
    leafGold: { ...blossomCard, textures: textures.leafGold, translucency: { color: '#ffd24a', wrap: 0.7 } },
    goldShade: { ...plain('#8a6414', 0.5, 0.6), sway: 0.2 },
    blossom: { ...blossomCard, textures: textures.blossom, translucency: { color: '#ffe8ee', wrap: 0.7 } },
    blossomShade: { ...plain('#b9a6a0', 0.8), sway: 0.2 },
} as const satisfies Record<string, MaterialSpec>;
