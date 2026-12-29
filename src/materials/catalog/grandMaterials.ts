import { type MaterialSpec, recipe } from '../materialSpec';
import { terrazzoTexture } from '../textures/bathTextures';
import {
    aggregateTexture,
    bookWallTexture,
    bushHammeredTexture,
    fanCarpetTexture,
    keyRackTexture,
    lozengeTileTexture,
    ribbedConcreteTexture,
    stripeWallTexture,
    tartanTexture,
    wovenTextileTexture,
} from '../textures/grandTextures';
import { ogeeDamaskTexture } from '../textures/hotelTextures';
import { skyFrescoTexture, wallFrescoTexture } from '../textures/palaceFrescoTexture';
import { damaskTexture, patternCarpetTexture } from '../textures/patternTextures';
import { boardFormedConcreteTexture, marbleTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { parquetTexture, plankTexture } from '../textures/woodTextures';
import { hex, laidAt, plain } from './helpers';

const textures = {
    hotelCarpet: recipe(() =>
        patternCarpetTexture({ seed: 61, ground: hex('#5a1f22'), inks: [hex('#c19a4b'), hex('#2a3a4a')] }),
    ),
    bookWall: recipe(() => bookWallTexture(8030)),
    giltLeaf: recipe(() => damaskTexture({ seed: 8031, ground: hex('#a87f34'), ink: hex('#d9b45e') })),
    hotelFans: recipe(() =>
        fanCarpetTexture({ seed: 8040, ground: hex('#16494c'), rib: hex('#4f8f86'), rim: hex('#c9a65a') }),
    ),
    hotelSeaStripe: recipe(() =>
        stripeWallTexture({ seed: 8041, ground: hex('#b9cfbf'), ink: hex('#8fb3a6'), bands: 5 }),
    ),
    hotelRedPile: recipe(() => damaskTexture({ seed: 8042, ground: hex('#6e0d14'), ink: hex('#8a141b') })),
    hotelRedDamask: recipe(() => ogeeDamaskTexture({ seed: 8043, ground: hex('#8c1219'), ink: hex('#b0242a') })),
    hotelRedLacquer: laidAt([1.6, 1.2], (meters) =>
        plankTexture({ seed: 8044, color: hex('#5c0a10'), boards: 2, gap: 0.01, contrast: 0.06, meters }),
    ),
    hotelRedCeiling: recipe(() => plasterTexture({ seed: 8045, color: hex('#7c1016') })),
    hotelSilverDamask: recipe(() => ogeeDamaskTexture({ seed: 8046, ground: hex('#c9c8c4'), ink: hex('#efeeea') })),
    keyRack: recipe(() => keyRackTexture(8047)),
    damask: recipe(() => damaskTexture({ seed: 62, ground: hex('#6f6a4a'), ink: hex('#8f8556') })),
    woodPanel: laidAt([1.8, 1], (meters) =>
        plankTexture({ seed: 63, color: hex('#5a3520'), boards: 3, gap: 0.03, contrast: 0.15, meters }),
    ),
    hotelCeiling: recipe(() => plasterTexture({ seed: 64, color: hex('#e8dfc8') })),
    marbleChecker: recipe(() =>
        marbleTexture({ seed: 65, base: hex('#ece6dc'), vein: hex('#8d8478'), alternate: hex('#2a2626'), slabs: 2 }),
    ),
    marbleWhite: recipe(() => marbleTexture({ seed: 66, base: hex('#f1ece4'), vein: hex('#a39a8f') })),
    palaceWall: recipe(() => plasterTexture({ seed: 67, color: hex('#e9c9bd') })),
    boardConcrete: laidAt([3, 1.8], (meters) =>
        boardFormedConcreteTexture({ seed: 68, color: hex('#9a978f'), meters }),
    ),
    polishedConcrete: recipe(() => plasterTexture({ seed: 69, color: hex('#8c8a85') })),
    grandTartan: recipe(() =>
        tartanTexture({ seed: 8001, ground: hex('#1f3a2c'), inks: [hex('#8a2630'), hex('#d8c27a')] }),
    ),
    grandParquet: laidAt([2.4, 2.4], (meters) =>
        parquetTexture({ laid: 'chevron', seed: 8002, color: hex('#8a5a30'), meters }),
    ),
    grandParquetPale: laidAt([3, 3], (meters) =>
        parquetTexture({ laid: 'chevron', seed: 8003, color: hex('#c9a46a'), pairs: 4, meters }),
    ),
    grandStripe: recipe(() => stripeWallTexture({ seed: 8004, ground: hex('#d9cfb0'), ink: hex('#6f8a6a') })),
    grandStripeRose: recipe(() =>
        stripeWallTexture({ seed: 8005, ground: hex('#e8d4c8'), ink: hex('#b0707a'), bands: 4 }),
    ),
    grandBlueDamask: recipe(() => damaskTexture({ seed: 8006, ground: hex('#2d4468'), ink: hex('#6a86b0') })),
    grandOak: laidAt([1.8, 1], (meters) =>
        plankTexture({ seed: 8007, color: hex('#a8794a'), boards: 4, gap: 0.02, contrast: 0.2, length: 1.2, meters }),
    ),
    grandEbony: laidAt([1.8, 1], (meters) =>
        plankTexture({ seed: 8008, color: hex('#2a1f1a'), boards: 3, gap: 0.015, contrast: 0.12, meters }),
    ),
    grandLacquer: laidAt([1.6, 1.2], (meters) =>
        plankTexture({ seed: 8009, color: hex('#2f5a44'), boards: 2, gap: 0.01, contrast: 0.08, meters }),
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
    grandCeilingBlue: recipe(() => plasterTexture({ seed: 8015, color: hex('#a8bcd0') })),
    frescoSky: recipe(() => skyFrescoTexture(8050)),
    frescoWalls: recipe(() => wallFrescoTexture(8051)),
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
            base: hex('#b8b2a6'),
            chips: [hex('#6a7a6a'), hex('#d8d0c0'), hex('#8a6a5a')],
        }),
    ),
    hallFloorDark: recipe(() => plasterTexture({ seed: 8025, color: hex('#4a4a48') })),
    hallRust: recipe(() => plasterTexture({ seed: 8026, color: hex('#8a5a3c') })),
};

/** The hotel, the palace and the brutalist halls. */
export const grandMaterials = {
    /** The red silk shade of a lamp on a supper table. */
    supperShade: { kind: 'emissive', color: '#ff5638', luminance: 3 },
    hotelCarpet: { kind: 'standard', textures: textures.hotelCarpet, repeatMeters: [2, 2] },
    damask: {
        kind: 'standard',
        textures: textures.damask,
        patches: { cover: 0.04, meters: 0.8, amount: 0.3, color: '#665433' },
        repeatMeters: [1.2, 1.6],
    },
    /** A smaller print of it, on the walls of an empty house. */
    paperOlive: {
        kind: 'standard',
        textures: textures.damask,
        color: '#efe3c4',
        patches: { cover: 0.3, meters: 1.6, amount: 0.6, color: '#4f4426' },
        repeatMeters: [0.42, 0.56],
    },
    /** Three storeys of the hotel in a colour of their own: fans on sea green, everything red, and black, white and silver. */
    hotelFans: { kind: 'standard', textures: textures.hotelFans, repeatMeters: [3.2, 3.2], footstep: 'carpet' },
    hotelSeaStripe: { kind: 'standard', textures: textures.hotelSeaStripe, repeatMeters: [1.8, 2] },
    hotelRedPile: {
        kind: 'standard',
        textures: textures.hotelRedPile,
        repeatMeters: [2, 2.6],
        roughness: 0.95,
        footstep: 'carpet',
    },
    hotelRedDamask: { kind: 'standard', textures: textures.hotelRedDamask, repeatMeters: [0.86, 1.18] },
    hotelRedLacquer: { kind: 'standard', ...textures.hotelRedLacquer },
    hotelRedCeiling: { kind: 'standard', textures: textures.hotelRedCeiling, repeatMeters: [3, 3] },
    hotelSilverDamask: { kind: 'standard', textures: textures.hotelSilverDamask, repeatMeters: [0.86, 1.18] },
    /** Eight by eight pigeonholes to a repeat, with their keys, painted. */
    keyRack: { kind: 'standard', textures: textures.keyRack, repeatMeters: [1.76, 1.76] },
    /** Five shelves of old books to a repeat, painted. */
    bookWall: { kind: 'standard', textures: textures.bookWall, repeatMeters: [1.9, 2.1] },
    /** Walls laid with gold leaf over a damask pattern. */
    giltLeaf: { kind: 'standard', textures: textures.giltLeaf, repeatMeters: [1.2, 1.6], roughness: 0.55 },
    woodPanel: { kind: 'standard', ...textures.woodPanel },
    hotelCeiling: {
        kind: 'standard',
        textures: textures.hotelCeiling,
        patches: { cover: 0.07, meters: 0.9, amount: 0.25 },
        repeatMeters: [3, 3],
    },
    marbleChecker: {
        kind: 'standard',
        textures: textures.marbleChecker,
        repeatMeters: [2.4, 2.4],
        reflection: { intensity: 1 },
        normalScale: 0.3,
    },
    marbleWhite: { kind: 'standard', textures: textures.marbleWhite, repeatMeters: [2, 2], normalScale: 0.3 },
    palaceWall: { kind: 'standard', textures: textures.palaceWall, repeatMeters: [3, 3] },
    palaceCeiling: {
        kind: 'standard',
        textures: textures.hotelCeiling,
        patches: { cover: 0.07, meters: 1.2, amount: 0.25 },
        repeatMeters: [4, 4],
        color: '#fff6e6',
    },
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
    grandParquet: { kind: 'standard', ...textures.grandParquet, footstep: 'wood' },
    grandParquetPale: {
        kind: 'standard',
        ...textures.grandParquetPale,
        footstep: 'wood',
        reflection: { intensity: 0.3 },
    },
    grandStripe: {
        kind: 'standard',
        textures: textures.grandStripe,
        patches: { cover: 0.04, meters: 0.9, amount: 0.25, color: '#594d38' },
        repeatMeters: [1.8, 2],
    },
    grandStripeRose: {
        kind: 'standard',
        textures: textures.grandStripeRose,
        patches: { cover: 0.04, meters: 0.9, amount: 0.25, color: '#594d38' },
        repeatMeters: [1.8, 2],
    },
    grandBlueDamask: {
        kind: 'standard',
        textures: textures.grandBlueDamask,
        patches: { cover: 0.04, meters: 0.8, amount: 0.3, color: '#665433' },
        repeatMeters: [1.2, 1.6],
    },
    grandOak: { kind: 'standard', ...textures.grandOak },
    grandEbony: {
        kind: 'standard',
        ...textures.grandEbony,
        clearcoat: { amount: 0.7, roughness: 0.15 },
    },
    /** The same black boards laid as a floor, waxed until they give back the lamps. */
    grandEbonyFloor: { kind: 'standard', ...textures.grandEbony, footstep: 'wood', reflection: { intensity: 0.7 } },
    grandLacquer: { kind: 'standard', ...textures.grandLacquer },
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
    grandSilkRose: {
        kind: 'standard',
        textures: textures.grandSilkRose,
        patches: { cover: 0.04, meters: 0.8, amount: 0.3, color: '#665433' },
        repeatMeters: [1.2, 1.6],
    },
    grandCeilingBlue: {
        kind: 'standard',
        textures: textures.grandCeilingBlue,
        patches: { cover: 0.07, meters: 1.2, amount: 0.17 },
        repeatMeters: [4, 4],
    },
    /** The sky painted on a palace's ceiling, one picture to a chunk. */
    grandFrescoSky: { kind: 'standard', textures: textures.frescoSky, repeatMeters: [16, 16] },
    /** The palace's wall paintings (`palaceFrescoCells`). */
    grandFrescoWalls: { kind: 'standard', textures: textures.frescoWalls },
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
        wear: 0.7,
    },
    hallFloorDark: {
        kind: 'standard',
        textures: textures.hallFloorDark,
        patches: { cover: 0.07, meters: 1.2, amount: 0.54 },
        repeatMeters: [4, 4],
        footstep: 'concrete',
        reflection: { intensity: 0.5 },
        roughness: 0.5,
    },
    hallRust: {
        kind: 'standard',
        textures: textures.hallRust,
        patches: { cover: 0.07, meters: 0.9, amount: 0.54 },
        repeatMeters: [3, 3],
        footstep: 'concrete',
    },
    boardConcrete: {
        kind: 'standard',
        ...textures.boardConcrete,
        patches: { cover: 0.09, meters: 1, amount: 0.35 },
        normalScale: 1.2,
    },
    polishedConcrete: {
        kind: 'standard',
        textures: textures.polishedConcrete,
        repeatMeters: [4, 4],
        reflection: { intensity: 0.6 },
        roughness: 0.6,
        normalScale: 0.2,
        wear: 1,
    },
} as const satisfies Record<string, MaterialSpec>;
