import { type MaterialSpec, recipe } from '../materialSpec';
import {
    bambooThicketTexture,
    bladeLeafTexture,
    cherrySprayTexture,
    fanLeafTexture,
    featherLeafTexture,
    hothouseGlassTexture,
    mapleSprayTexture,
    rakedGravelTexture,
    splitLeafTexture,
    tatamiTexture,
} from '../textures/gardenTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { leafClusterTexture, mossTexture } from '../textures/wildTextures';
import { plankTexture } from '../textures/woodTextures';
import { grout, hex, laidAt, leafCard, plain, swatches, tiles } from './helpers';

const textures = {
    palmLeaf: recipe(() =>
        featherLeafTexture({
            seed: 9901,
            color: hex('#33591f'),
            tip: hex('#7f9c3a'),
            leaflets: 30,
            rake: 0.13,
            fullness: 0.62,
            stalk: 0.09,
            broadest: 0.36,
        }),
    ),
    fernFrond: recipe(() =>
        featherLeafTexture({
            seed: 9902,
            color: hex('#2f6220'),
            tip: hex('#86ad3e'),
            leaflets: 24,
            rake: 0.05,
            fullness: 0.94,
            stalk: 0.05,
            broadest: 0.3,
            lobes: 9,
        }),
    ),
    bananaLeaf: recipe(() => bladeLeafTexture({ seed: 9903, color: hex('#3f7424'), tip: hex('#8db648'), tears: 0.42 })),
    fanLeaf: recipe(() => fanLeafTexture({ seed: 9904, color: hex('#2f5a26'), tip: hex('#6d9440'), blades: 22 })),
    splitLeaf: recipe(() => splitLeafTexture({ seed: 9905, color: hex('#23501f'), tip: hex('#5f8f39'), fingers: 9 })),
    hothouseGlass: recipe(() => hothouseGlassTexture({ seed: 9906, fronds: 16, algae: 0.3 })),
    aridGlass: recipe(() => hothouseGlassTexture({ seed: 9907, fronds: 0, algae: 0.05 })),
    overgrownGlass: recipe(() => hothouseGlassTexture({ seed: 9908, fronds: 70, algae: 0.95 })),
    rakedGravel: recipe(() => rakedGravelTexture({ seed: 9909, color: hex('#d3c5a6'), furrows: 16 })),
    bambooLeaf: recipe(() =>
        featherLeafTexture({
            seed: 9911,
            color: hex('#4f7a24'),
            tip: hex('#a9c455'),
            leaflets: 7,
            rake: 0.3,
            fullness: 0.42,
            stalk: 0.08,
            broadest: 0.45,
        }),
    ),
    mapleRed: recipe(() => mapleSprayTexture({ seed: 9912, color: hex('#7d0f08'), tip: hex('#e2431a') })),
    mapleGold: recipe(() => mapleSprayTexture({ seed: 9913, color: hex('#b8500a'), tip: hex('#f5ae2a') })),
    cherry: recipe(() => cherrySprayTexture({ seed: 9920, color: hex('#d8608f'), tip: hex('#ffe4ef') })),
    tatami: recipe(() => tatamiTexture({ seed: 9921, color: hex('#b7ab72') })),
    cedarBoards: laidAt([1.6, 1.6], (meters) =>
        plankTexture({ seed: 9922, color: hex('#8a5733'), meters, boards: 6, gap: 0.02, contrast: 0.22 }),
    ),
    lacquerBoards: laidAt([1.8, 1.8], (meters) =>
        plankTexture({ seed: 9923, color: hex('#120a08'), meters, boards: 5, gap: 0.008, contrast: 0.12 }),
    ),
    azalea: recipe(() => leafClusterTexture({ seed: 9914, color: hex('#c2185f'), tip: hex('#ff8fc0') })),
    azaleaPale: recipe(() => leafClusterTexture({ seed: 9915, color: hex('#dc86a8'), tip: hex('#fff0f5') })),
    bambooThicket: recipe(() => bambooThicketTexture({ seed: 9916, color: hex('#5f7a2c'), tip: hex('#b9bf62') })),
    gardenMoss: recipe(() => mossTexture({ seed: 9918, color: hex('#2c4218'), tint: hex('#6f8a30') })),
    gardenSand: laidAt([2.4, 2.4], (meters) =>
        photoGroundTexture({ seed: 9917, color: hex('#c9a878'), meters, ground: 'gravel' }),
    ),
    flags: tiles({
        seed: 9910,
        size: 512,
        columns: 3,
        rows: 4,
        staggered: true,
        swatches: swatches(['#8b8d80', 4], ['#7c8074', 3], ['#979788', 2], ['#6f7566', 1]),
        groutWidth: 0.05,
        bevelWidth: 0.07,
        grout: grout('#36402a', 0.95),
        roughnessRange: [0.42, 0.75],
        brightnessJitter: 0.14,
        grime: 0.6,
    }),
    brick: tiles({
        seed: 9919,
        size: 512,
        columns: 5,
        rows: 10,
        staggered: true,
        swatches: swatches(['#8f5a3e', 5], ['#7e4b35', 4], ['#9a6546', 2], ['#7a4d39', 2]),
        groutWidth: 0.07,
        bevelWidth: 0.08,
        grout: grout('#3a3a2a', 0.95),
        roughnessRange: [0.6, 0.9],
        brightnessJitter: 0.16,
        grime: 0.2,
    }),
};

/** Eight metres of a hothouse's wall to a repeat, and sixteen up, so the evening behind the glass never comes twice. */
const hothouseWall = {
    kind: 'emissive',
    color: '#ffffff',
    luminance: 2.6,
    repeatMeters: [8, 16],
    daylight: true,
} satisfies MaterialSpec;

/** A leaf big enough to stand in the sun's way: it throws a shadow, and cuts the light in the air behind it. */
export const houseLeaf = { ...leafCard, castShadow: 'near' } satisfies MaterialSpec;

/**
 * The botanical gardens: glass running with wet, the stone their paths are laid in, and leaves painted whole, each on a
 * card with its stalk at one end (see `construction/props/gardenProps.ts`).
 */
export const gardenMaterials = {
    hothouseGlass: { ...hothouseWall, textures: textures.hothouseGlass },
    /** The clean dry glass of the cactus house. */
    aridGlass: { ...hothouseWall, luminance: 3.2, textures: textures.aridGlass },
    /** Glass so thick with leaves and slime that the light through it is green. */
    overgrownGlass: { ...hothouseWall, color: '#dfe6b8', luminance: 1.9, textures: textures.overgrownGlass },
    /** The evening in a hothouse's wall as it shows from afar: the sky, and the trees dark along its foot. */
    farEvening: { kind: 'emissive', color: '#f07c3c', luminance: 1.35 },
    farTreetops: { kind: 'emissive', color: '#4a2610', luminance: 1 },
    gardenIron: plain('#33413a', 0.5, 0.2),
    /** The palm court's floor: old brick laid flat, moss coming up in the joints. */
    gardenBrick: {
        kind: 'standard',
        textures: textures.brick,
        patches: { cover: 0.12, meters: 0.5, amount: 0.5, color: '#4b5430', roughness: 0.1 },
        repeatMeters: [1.15, 1.15],
    },
    gardenFlags: {
        kind: 'standard',
        textures: textures.flags,
        repeatMeters: [1.8, 1.6],
        patches: { cover: 0.25, meters: 1.1, amount: 0.5, color: '#3f4d2a', roughness: 0.1 },
        condensation: 0.35,
    },
    rakedGravel: { kind: 'standard', textures: textures.rakedGravel, repeatMeters: [2, 2] },
    /** The same gravel drawn up in ridges round a stone, too narrow for furrows of its own. */
    rakedGravelLoose: { ...plain('#c4b592', 0.95), footstep: 'gravel' },
    palmLeaf: { ...houseLeaf, textures: textures.palmLeaf, translucency: { color: '#7ea02c', wrap: 0.7 } },
    fernFrond: {
        ...houseLeaf,
        unmirrored: true,
        textures: textures.fernFrond,
        translucency: { color: '#78a828', wrap: 0.7 },
    },
    bananaLeaf: { ...houseLeaf, textures: textures.bananaLeaf, translucency: { color: '#9cc23a', wrap: 0.8 } },
    fanLeaf: { ...houseLeaf, textures: textures.fanLeaf, translucency: { color: '#6a9430', wrap: 0.6 } },
    splitLeaf: { ...houseLeaf, textures: textures.splitLeaf, translucency: { color: '#5c8a2c', wrap: 0.5 } },
    cactusGreen: { ...plain('#5d7a4a', 0.75), solid: { pattern: 'patina', color: '#8a9a62', scale: 2.2, amount: 0.4 } },
    /** The Japanese garden: its bamboo and the wall of it round the outside, its maples and azaleas, lacquer and tiles. */
    bambooLeaf: { ...houseLeaf, textures: textures.bambooLeaf, translucency: { color: '#a8c23a', wrap: 0.8 } },
    bambooCulm: { ...plain('#7d9440', 0.45), sway: 0.06 },
    bambooThicket: { kind: 'standard', textures: textures.bambooThicket, repeatMeters: [4, 8] },
    mapleRed: { ...houseLeaf, textures: textures.mapleRed, translucency: { color: '#ff4a14', wrap: 0.9 } },
    mapleRedShade: plain('#6e1a0c', 0.85),
    mapleGold: { ...houseLeaf, textures: textures.mapleGold, translucency: { color: '#ffa21e', wrap: 0.9 } },
    mapleGoldShade: plain('#8a4a10', 0.85),
    /** Cherry in full flower, the sun through it. */
    cherry: { ...houseLeaf, textures: textures.cherry, translucency: { color: '#ffc9de', wrap: 0.9 } },
    cherryShade: plain('#b56a86', 0.85),
    azalea: { ...leafCard, textures: textures.azalea, translucency: { color: '#ff4f98', wrap: 0.7 } },
    azaleaPale: { ...leafCard, textures: textures.azaleaPale, translucency: { color: '#ffc4d8', wrap: 0.7 } },
    azaleaShade: plain('#5a2a3a', 0.9),
    gardenMoss: {
        kind: 'standard',
        textures: textures.gardenMoss,
        patches: { cover: 0.3, meters: 0.9, amount: 0.35, color: '#1d2f10' },
        repeatMeters: [2.2, 2.2],
    },
    gardenSand: { kind: 'standard', ...textures.gardenSand },
    /** The low stones along a path, the lilies on the ponds and the caps on the bridges' posts: small, and so plain. */
    edgeStone: plain('#83857e', 0.92),
    lilyPad: plain('#3f6b35', 0.55),
    lilyPadPale: plain('#6d9a48', 0.55),
    lilyPink: plain('#c98aa2', 0.75),
    bridgeCap: plain('#4a6f62', 0.65, 0.25),
    gardenPlaster: plain('#e9e0cc', 0.9),
    bridgeRed: plain('#a82413', 0.42),
    cushionRed: plain('#b03a1c', 0.92),
    latticeGreen: plain('#2f6a4c', 0.55),
    pavilionTimber: plain('#3a2a20', 0.75),
    /** The tea houses' warm cedar, their straw mats and paper screens, and boards rubbed until they hold the garden. */
    cedar: plain('#6b3c22', 0.6),
    cedarBoards: { kind: 'standard', ...textures.cedarBoards, footstep: 'wood' },
    tatami: { kind: 'standard', textures: textures.tatami, repeatMeters: [0.9, 1.8], footstep: 'carpet' },
    shojiPaper: { ...plain('#efe4cd', 0.9), translucency: { color: '#ffd6a0', wrap: 0.9 } },
    /** Glass kept so clean that only its frame says it is there. */
    clearPane: { kind: 'glass', color: '#9fb0a6', opacity: 0.05 },
    lacquerBoards: {
        kind: 'standard',
        ...textures.lacquerBoards,
        footstep: 'wood',
        roughness: 0.09,
        normalScale: 0.25,
        reflection: { intensity: 1 },
    },
    pavilionTile: plain('#4a5550', 0.6),
    /** Still pond water, dark enough to hold the trees and the sky upside down. */
    mirrorPond: { kind: 'water', color: '#1c2f26', clarity: 0.3 },
    heronWhite: plain('#e8e5e0', 0.6),
    heronGrey: plain('#8d97a3', 0.85),
    heronWing: plain('#56606e', 0.85),
    heronLeg: plain('#6a5a34', 0.7),
    agaveBlue: { ...plain('#7f9a88', 0.7), translucency: { color: '#8fae90', wrap: 0.4 } },
} satisfies Record<string, MaterialSpec>;
