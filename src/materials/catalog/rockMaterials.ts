import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import { caveRockTexture, flowstoneTexture, guanoTexture, pictographTexture } from '../textures/rockTextures';
import { strataTexture } from '../textures/stoneTextures';
import { plankTexture } from '../textures/woodTextures';
import { fringe, glow, hex, laidAt, plain } from './helpers';

/** The canyon's red sand, painted again for the ragged fringe it lays over the ground beside it. */
const canyonSandMeters: Vec2 = [3, 3];
const canyonSandSurface = () =>
    photoGroundTexture({ seed: 163, color: hex('#b98058'), meters: canyonSandMeters, ground: 'sand' });

const textures = {
    canyonRock: recipe(() => strataTexture({ seed: 161, color: hex('#b06a3c'), band: hex('#7c3a22'), beds: 9 })),
    canyonRockPale: recipe(() => strataTexture({ seed: 162, color: hex('#c99a6c'), band: hex('#a0603a'), beds: 6 })),
    canyonSand: recipe(canyonSandSurface),
    caveRock: recipe(() =>
        caveRockTexture({ seed: 164, color: hex('#55504a'), stain: hex('#3a2f26'), wetness: 0.35, pits: 0.2 }),
    ),
    caveRockWet: recipe(() =>
        caveRockTexture({ seed: 165, color: hex('#3f3d38'), stain: hex('#263028'), wetness: 0.9, pits: 0.1 }),
    ),
    caveFloor: laidAt([2.2, 2.2], (meters) =>
        photoGroundTexture({ seed: 166, color: hex('#4a4540'), meters, ground: 'gravel' }),
    ),
    canyonRockViolet: recipe(() => strataTexture({ seed: 751, color: hex('#8a5a62'), band: hex('#4c2e3e'), beds: 8 })),
    canyonRockBuff: recipe(() => strataTexture({ seed: 752, color: hex('#d2b078'), band: hex('#9a7a4a'), beds: 11 })),
    caveLimestone: recipe(() =>
        caveRockTexture({ seed: 753, color: hex('#b4ab96'), stain: hex('#8a6a46'), wetness: 0.5, pits: 0.05 }),
    ),
    caveBasalt: recipe(() =>
        caveRockTexture({ seed: 754, color: hex('#36373c'), stain: hex('#4a3a30'), wetness: 0.4, pits: 0.8 }),
    ),
    flowstone: recipe(() => flowstoneTexture({ seed: 755, color: hex('#cbbfa6') })),
    dripstone: recipe(() => flowstoneTexture({ seed: 761, color: hex('#8e8473'), size: 256 })),
    pictograph: recipe(() => pictographTexture({ seed: 756, color: hex('#cfa070') })),
    guano: recipe(() => guanoTexture({ seed: 757, color: hex('#2a2622') })),
    caveSand: laidAt([2.4, 2.4], (meters) =>
        photoGroundTexture({ seed: 758, color: hex('#5e564a'), meters, ground: 'sand' }),
    ),
    minePlank: laidAt([0.3, 1.4], (meters) =>
        plankTexture({
            seed: 759,
            color: hex('#5a4a34'),
            boards: 1,
            gap: 0.04,
            contrast: 0.4,
            wood: 'weatheredWood',
            meters,
        }),
    ),
    plankOld: laidAt([0.25, 1.2], (meters) =>
        plankTexture({
            seed: 167,
            color: hex('#6e6048'),
            boards: 1,
            gap: 0.03,
            contrast: 0.3,
            wood: 'weatheredWood',
            meters,
        }),
    ),
};

const canyonSand = {
    kind: 'standard',
    textures: textures.canyonSand,
    repeatMeters: canyonSandMeters,
} satisfies StandardSpec;

/** Bare rock: sandstone canyons cut by water long gone, and the dark, wet stone of caves. */
export const rockMaterials = {
    canyonRock: { kind: 'standard', textures: textures.canyonRock, repeatMeters: [6, 4.5], normalScale: 1.4 },
    canyonRockPale: { kind: 'standard', textures: textures.canyonRockPale, repeatMeters: [5, 3.5], normalScale: 1.3 },
    canyonSand,
    canyonSandFringe: fringe(canyonSand, canyonSandSurface, 8234),
    /** Sun falling into a slot canyon, gold with the dust and the sandstone it glances off. */
    canyonSunShaft: { kind: 'volume', color: '#ffd29a', intensity: 0.16, daylight: true },
    caveRock: {
        kind: 'standard',
        textures: textures.caveRock,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#3a2f26' },
        repeatMeters: [4, 3],
        normalScale: 1.5,
    },
    caveRockWet: {
        kind: 'standard',
        textures: textures.caveRockWet,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#263028' },
        repeatMeters: [4, 3],
        normalScale: 1.4,
        condensation: 0.6,
    },
    caveFloor: {
        kind: 'standard',
        ...textures.caveFloor,
        reflection: { intensity: 0.3 },
    },
    canyonRockViolet: {
        kind: 'standard',
        textures: textures.canyonRockViolet,
        repeatMeters: [6, 4.5],
        normalScale: 1.4,
    },
    canyonRockBuff: { kind: 'standard', textures: textures.canyonRockBuff, repeatMeters: [5, 3.8], normalScale: 1.3 },
    caveLimestone: {
        kind: 'standard',
        textures: textures.caveLimestone,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#8a6a46' },
        repeatMeters: [4, 3],
        normalScale: 1.4,
        condensation: 0.5,
    },
    caveBasalt: {
        kind: 'standard',
        textures: textures.caveBasalt,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#4a3a30' },
        repeatMeters: [3.2, 3.2],
        normalScale: 1.6,
    },
    /** Calcite poured smooth over stone, rippled, cream and rose. */
    flowstone: {
        kind: 'standard',
        textures: textures.flowstone,
        repeatMeters: [2.5, 2.5],
        normalScale: 1.2,
        footstep: 'gravel',
        translucency: { color: '#e8d4b8', wrap: 0.25 },
    },
    /** Stone painted with ochre and chalk marks. */
    pictograph: { kind: 'standard', textures: textures.pictograph, repeatMeters: [4, 4] },
    /** Dark droppings and dust under a roost. */
    guano: { kind: 'standard', textures: textures.guano, repeatMeters: [2, 2], footstep: 'gravel' },
    /** Fine pale sand on the shore of a dark lake. */
    caveSand: { kind: 'standard', ...textures.caveSand, footstep: 'sand' },
    /** Timber of a mine: dark with damp, split along the grain. */
    minePlank: { kind: 'standard', ...textures.minePlank },
    /** Rails, bolts and a cart's body, brown with rust. */
    railIron: { ...plain('#4a3426', 0.8, 0.6) },
    /** A crystal that lights from within, cold and blue-white. */
    crystalGlow: glow('#9ad8ff', 2.2),
    /** A crystal that lights from within, violet. */
    crystalViolet: glow('#c39aff', 2),
    /** Quartz: clear, pale, throwing back what light there is. */
    crystalClear: { kind: 'glass', color: '#dfeaf2', opacity: 0.55 },
    /** Dried ochre and chalk for painted marks. */
    ochre: plain('#8a3a22', 0.95),
    /** Hanging garden moss: wet green. */
    seepMoss: { ...plain('#3f6a2a', 0.8), sway: 0.04 },
    /** Rainwater left standing in a rock basin, tea-dark and still. */
    canyonWater: { kind: 'water', color: '#2f4640', clarity: 0.5 },
    /** Planks of a bridge no one has mended: grey, split and dry. */
    plankOld: { kind: 'standard', ...textures.plankOld },
    /** Rope gone stiff and the colour of straw. */
    rope: plain('#8a7650', 0.95),
    /** Wood bleached white by years of sun. */
    bleachedWood: plain('#cfc3ad', 0.9),
    /** Water pooled in the dark, still and black, clear only close to. */
    caveWater: { kind: 'water', color: '#12232a', clarity: 0.6 },
    /** Faint blue-green glow of something living on the rock. */
    glowMoss: glow('#6fffd0', 0.9),
    /** A miner's caged work lamp. */
    workLamp: glow('#ffd08a', 6),
    /** Dripstone: wet calcite ringed where it grew, stained amber and rose. */
    dripstone: {
        kind: 'standard',
        textures: textures.dripstone,
        repeatMeters: [0.7, 1.4],
        normalScale: 1.1,
        translucency: { color: '#d8c8aa', wrap: 0.25 },
    },
} as const satisfies Record<string, MaterialSpec>;
