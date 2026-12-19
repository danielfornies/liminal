import { type MaterialSpec, recipe } from '../materialSpec';
import {
    aggregateTexture,
    bushHammeredTexture,
    lozengeTileTexture,
    parquetTexture,
    ribbedConcreteTexture,
    stripeWallTexture,
    tartanTexture,
    wovenTextileTexture,
} from '../textures/grandTextures';
import { damaskTexture, patternCarpetTexture, plankTexture } from '../textures/patternTextures';
import { boardFormedConcreteTexture, marbleTexture, terrazzoTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

const textures = {
    hotelCarpet: recipe(() =>
        patternCarpetTexture({ seed: 61, ground: hex('#5a1f22'), inks: [hex('#c19a4b'), hex('#2a3a4a')] }),
    ),
    damask: recipe(() => damaskTexture({ seed: 62, ground: hex('#6f6a4a'), ink: hex('#8f8556') })),
    woodPanel: recipe(() => plankTexture({ seed: 63, color: hex('#5a3520'), boards: 3, gap: 0.03, contrast: 0.15 })),
    hotelCeiling: recipe(() => plasterTexture({ seed: 64, color: hex('#e8dfc8'), stain: 0.12 })),
    marbleChecker: recipe(() =>
        marbleTexture({ seed: 65, base: hex('#ece6dc'), vein: hex('#8d8478'), alternate: hex('#2a2626'), slabs: 2 }),
    ),
    marbleWhite: recipe(() => marbleTexture({ seed: 66, base: hex('#f1ece4'), vein: hex('#a39a8f') })),
    palaceWall: recipe(() => plasterTexture({ seed: 67, color: hex('#e9c9bd'), stain: 0.05 })),
    boardConcrete: recipe(() => boardFormedConcreteTexture({ seed: 68, color: hex('#9a978f') })),
    polishedConcrete: recipe(() => plasterTexture({ seed: 69, color: hex('#8c8a85'), stain: 0.25 })),
    grandTartan: recipe(() =>
        tartanTexture({ seed: 8001, ground: hex('#1f3a2c'), inks: [hex('#8a2630'), hex('#d8c27a')] }),
    ),
    grandParquet: recipe(() => parquetTexture({ seed: 8002, color: hex('#8a5a30') })),
    grandParquetPale: recipe(() => parquetTexture({ seed: 8003, color: hex('#c9a46a'), pairs: 4 })),
    grandStripe: recipe(() => stripeWallTexture({ seed: 8004, ground: hex('#d9cfb0'), ink: hex('#6f8a6a') })),
    grandStripeRose: recipe(() =>
        stripeWallTexture({ seed: 8005, ground: hex('#e8d4c8'), ink: hex('#b0707a'), bands: 4 }),
    ),
    grandBlueDamask: recipe(() => damaskTexture({ seed: 8006, ground: hex('#2d4468'), ink: hex('#6a86b0') })),
    grandOak: recipe(() => plankTexture({ seed: 8007, color: hex('#a8794a'), boards: 4, gap: 0.02, contrast: 0.2 })),
    grandEbony: recipe(() =>
        plankTexture({ seed: 8008, color: hex('#2a1f1a'), boards: 3, gap: 0.015, contrast: 0.12 }),
    ),
    grandLacquer: recipe(() =>
        plankTexture({ seed: 8009, color: hex('#2f5a44'), boards: 2, gap: 0.01, contrast: 0.08 }),
    ),
    grandLozenge: recipe(() =>
        lozengeTileTexture({ seed: 8010, octagon: hex('#e4dccb'), dot: hex('#3a4a5a'), grout: hex('#6a645a') }),
    ),
    grandGreenMarble: recipe(() =>
        marbleTexture({ seed: 8011, base: hex('#2f4a3c'), vein: hex('#c9d4c0'), alternate: hex('#e8e2d2'), slabs: 2 }),
    ),
    grandRoseMarble: recipe(() => marbleTexture({ seed: 8012, base: hex('#d8b4a8'), vein: hex('#8a5a54') })),
    grandBlackMarbleFloor: recipe(() =>
        marbleTexture({ seed: 8013, base: hex('#1c1b1d'), vein: hex('#a79f92'), alternate: hex('#d9d2c4'), slabs: 4 }),
    ),
    grandSilkRose: recipe(() => damaskTexture({ seed: 8014, ground: hex('#b87a82'), ink: hex('#d9a8a8') })),
    grandCeilingBlue: recipe(() => plasterTexture({ seed: 8015, color: hex('#a8bcd0'), stain: 0.08 })),
    grandTapestry: recipe(() =>
        wovenTextileTexture({ seed: 8016, warp: hex('#6a2a2a'), weft: hex('#3a4a3a'), pattern: hex('#d0b060') }),
    ),
    grandTapestryBlue: recipe(() =>
        wovenTextileTexture({ seed: 8017, warp: hex('#2a3a5a'), weft: hex('#5a4a3a'), pattern: hex('#c8c0a0') }),
    ),
    hallAggregate: recipe(() =>
        aggregateTexture({
            seed: 8020,
            matrix: hex('#8a8883'),
            stones: [hex('#c4bfb2'), hex('#6a6a68'), hex('#a8957a')],
        }),
    ),
    hallRibbed: recipe(() => ribbedConcreteTexture({ seed: 8021, color: hex('#a09d96') })),
    hallBush: recipe(() => bushHammeredTexture({ seed: 8022, color: hex('#8f8c85') })),
    hallBushDark: recipe(() => bushHammeredTexture({ seed: 8023, color: hex('#5c5b58') })),
    hallTerrazzo: recipe(() =>
        terrazzoTexture({
            seed: 8024,
            matrix: hex('#b8b2a6'),
            chips: [hex('#6a7a6a'), hex('#d8d0c0'), hex('#8a6a5a')],
        }),
    ),
    hallFloorDark: recipe(() => plasterTexture({ seed: 8025, color: hex('#4a4a48'), stain: 0.3 })),
    hallRust: recipe(() => plasterTexture({ seed: 8026, color: hex('#8a5a3c'), stain: 0.3 })),
};

/** The hotel, the palace and the brutalist halls. */
export const grandMaterials = {
    hotelCarpet: { kind: 'standard', textures: textures.hotelCarpet, repeatMeters: [2, 2] },
    damask: { kind: 'standard', textures: textures.damask, repeatMeters: [1.2, 1.6] },
    woodPanel: { kind: 'standard', textures: textures.woodPanel, repeatMeters: [1.8, 1] },
    hotelCeiling: { kind: 'standard', textures: textures.hotelCeiling, repeatMeters: [3, 3] },
    marbleChecker: {
        kind: 'standard',
        textures: textures.marbleChecker,
        repeatMeters: [2.4, 2.4],
        reflection: { intensity: 1 },
        normalScale: 0.3,
    },
    marbleWhite: { kind: 'standard', textures: textures.marbleWhite, repeatMeters: [2, 2], normalScale: 0.3 },
    palaceWall: { kind: 'standard', textures: textures.palaceWall, repeatMeters: [3, 3] },
    palaceCeiling: { kind: 'standard', textures: textures.hotelCeiling, repeatMeters: [4, 4], color: '#fff6e6' },
    velvet: plain('#5e0f1a', 0.9),
    grandVelvetGreen: plain('#1f4a38', 0.9),
    grandVelvetBlue: plain('#1f2f5a', 0.9),
    grandLeather: plain('#4a2a1a', 0.55),
    grandLeatherBlack: plain('#1c1816', 0.5),
    grandFelt: plain('#1f5a3a', 0.98),
    grandCopper: plain('#b0653a', 0.3, 0.9),
    grandIvory: plain('#e8e0cc', 0.4),
    grandCanvas: plain('#c8bfa4', 0.95),
    grandWickerPale: plain('#b89a64', 0.85),
    grandTartan: { kind: 'standard', textures: textures.grandTartan, repeatMeters: [2, 2], footstep: 'carpet' },
    grandParquet: { kind: 'standard', textures: textures.grandParquet, repeatMeters: [2.4, 2.4], footstep: 'wood' },
    grandParquetPale: {
        kind: 'standard',
        textures: textures.grandParquetPale,
        repeatMeters: [3, 3],
        footstep: 'wood',
        reflection: { intensity: 0.3 },
    },
    grandStripe: { kind: 'standard', textures: textures.grandStripe, repeatMeters: [1.8, 2] },
    grandStripeRose: { kind: 'standard', textures: textures.grandStripeRose, repeatMeters: [1.8, 2] },
    grandBlueDamask: { kind: 'standard', textures: textures.grandBlueDamask, repeatMeters: [1.2, 1.6] },
    grandOak: { kind: 'standard', textures: textures.grandOak, repeatMeters: [1.8, 1] },
    grandEbony: {
        kind: 'standard',
        textures: textures.grandEbony,
        repeatMeters: [1.8, 1],
        clearcoat: { amount: 0.7, roughness: 0.15 },
    },
    grandLacquer: { kind: 'standard', textures: textures.grandLacquer, repeatMeters: [1.6, 1.2] },
    grandLozenge: {
        kind: 'standard',
        textures: textures.grandLozenge,
        repeatMeters: [2.4, 2.4],
        footstep: 'tile',
        reflection: { intensity: 0.5 },
    },
    grandGreenMarble: {
        kind: 'standard',
        textures: textures.grandGreenMarble,
        repeatMeters: [2.4, 2.4],
        footstep: 'tile',
        reflection: { intensity: 1 },
        normalScale: 0.3,
    },
    grandRoseMarble: { kind: 'standard', textures: textures.grandRoseMarble, repeatMeters: [2, 2], normalScale: 0.3 },
    grandBlackMarbleFloor: {
        kind: 'standard',
        textures: textures.grandBlackMarbleFloor,
        repeatMeters: [3.2, 3.2],
        footstep: 'tile',
        reflection: { intensity: 1 },
        normalScale: 0.3,
    },
    grandSilkRose: { kind: 'standard', textures: textures.grandSilkRose, repeatMeters: [1.2, 1.6] },
    grandCeilingBlue: { kind: 'standard', textures: textures.grandCeilingBlue, repeatMeters: [4, 4] },
    grandTapestry: { kind: 'standard', textures: textures.grandTapestry, repeatMeters: [2, 3] },
    grandTapestryBlue: { kind: 'standard', textures: textures.grandTapestryBlue, repeatMeters: [2, 3] },
    hallAggregate: {
        kind: 'standard',
        textures: textures.hallAggregate,
        repeatMeters: [3, 3],
        footstep: 'concrete',
        reflection: { intensity: 0.3 },
    },
    hallRibbed: { kind: 'standard', textures: textures.hallRibbed, repeatMeters: [2.4, 2.4], normalScale: 1.4 },
    hallBush: { kind: 'standard', textures: textures.hallBush, repeatMeters: [2.4, 2.4], normalScale: 1.2 },
    hallBushDark: { kind: 'standard', textures: textures.hallBushDark, repeatMeters: [2.4, 2.4], normalScale: 1.2 },
    hallTerrazzo: {
        kind: 'standard',
        textures: textures.hallTerrazzo,
        repeatMeters: [3, 3],
        footstep: 'tile',
        reflection: { intensity: 0.5 },
    },
    hallFloorDark: {
        kind: 'standard',
        textures: textures.hallFloorDark,
        repeatMeters: [4, 4],
        footstep: 'concrete',
        reflection: { intensity: 0.5 },
        roughness: 0.5,
    },
    hallRust: { kind: 'standard', textures: textures.hallRust, repeatMeters: [3, 3], footstep: 'concrete' },
    boardConcrete: { kind: 'standard', textures: textures.boardConcrete, repeatMeters: [3, 1.8], normalScale: 1.2 },
    polishedConcrete: {
        kind: 'standard',
        textures: textures.polishedConcrete,
        repeatMeters: [4, 4],
        reflection: { intensity: 0.6 },
        roughness: 0.6,
    },
} as const satisfies Record<string, MaterialSpec>;
