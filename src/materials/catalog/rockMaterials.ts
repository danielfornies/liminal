import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import {
    caveRockTexture,
    cragRockTexture,
    dryStoneTexture,
    flowstoneTexture,
    guanoTexture,
    pictographTexture,
} from '../textures/rockTextures';
import { strataTexture } from '../textures/stoneTextures';
import { plankTexture } from '../textures/woodTextures';
import { glow, hex, laidAt, plain } from './helpers';

/** The canyon's red sand, painted again for the ragged fringe it lays over the ground beside it. */
const canyonSandMeters: Vec2 = [3, 3];
const canyonSandSurface = () =>
    photoGroundTexture({ seed: 163, color: hex('#b98058'), meters: canyonSandMeters, ground: 'sand' });

const textures = {
    canyonRock: laidAt([6, 4.5], (meters) =>
        strataTexture({ seed: 161, color: hex('#b06a3c'), band: hex('#7c3a22'), beds: 9, meters }),
    ),
    canyonRockPale: laidAt([5, 3.5], (meters) =>
        strataTexture({ seed: 162, color: hex('#c99a6c'), band: hex('#a0603a'), beds: 6, meters }),
    ),
    canyonSand: recipe(canyonSandSurface),
    caveRock: laidAt([4, 3], (meters) =>
        caveRockTexture({ seed: 164, color: hex('#55504a'), stain: hex('#3a2f26'), wetness: 0.35, pits: 0.2, meters }),
    ),
    caveRockWet: laidAt([4, 3], (meters) =>
        caveRockTexture({ seed: 165, color: hex('#3f3d38'), stain: hex('#263028'), wetness: 0.9, pits: 0.1, meters }),
    ),
    caveFloor: laidAt([2.2, 2.2], (meters) =>
        photoGroundTexture({ seed: 166, color: hex('#4a4540'), meters, ground: 'gravel' }),
    ),
    canyonRockViolet: laidAt([6, 4.5], (meters) =>
        strataTexture({ seed: 751, color: hex('#c08d80'), band: hex('#8c5a62'), beds: 8, meters }),
    ),
    canyonRockBuff: laidAt([5, 3.8], (meters) =>
        strataTexture({ seed: 752, color: hex('#d2b078'), band: hex('#9a7a4a'), beds: 11, meters }),
    ),
    caveLimestone: laidAt([4, 3], (meters) =>
        caveRockTexture({ seed: 753, color: hex('#b4ab96'), stain: hex('#8a6a46'), wetness: 0.5, pits: 0.05, meters }),
    ),
    caveBasalt: laidAt([3.2, 3.2], (meters) =>
        caveRockTexture({ seed: 754, color: hex('#36373c'), stain: hex('#4a3a30'), wetness: 0.4, pits: 0.8, meters }),
    ),
    flowstone: recipe(() => flowstoneTexture({ seed: 755, color: hex('#cbbfa6') })),
    dripstone: recipe(() => flowstoneTexture({ seed: 761, color: hex('#8e8473'), size: 256 })),
    pictograph: recipe(() => pictographTexture({ seed: 756, color: hex('#cfa070') })),
    guano: recipe(() => guanoTexture({ seed: 757, color: hex('#2a2622') })),
    caveSand: laidAt([2.4, 2.4], (meters) =>
        photoGroundTexture({ seed: 758, color: hex('#5e564a'), meters, ground: 'sand' }),
    ),
    minePlank: laidAt([1.6, 1.2], (meters) =>
        plankTexture({
            seed: 759,
            color: hex('#5a4a34'),
            boards: 4,
            gap: 0.04,
            contrast: 0.4,
            wood: 'weatheredWood',
            meters,
        }),
    ),
    fieldStone: laidAt([2, 2], (meters) => dryStoneTexture({ seed: 776, color: hex('#7f7b6e'), meters })),
    cabinBoards: laidAt([1.3, 2.6], (meters) =>
        plankTexture({
            seed: 778,
            color: hex('#77604a'),
            boards: 8,
            gap: 0.035,
            contrast: 0.3,
            length: 1.3,
            meters,
        }),
    ),
    cragRock: laidAt([3.7, 3.7], (meters) =>
        cragRockTexture({ seed: 771, color: hex('#66675f'), stain: hex('#2f3a26'), wetness: 0.45, meters }),
    ),
    cragPale: laidAt([3.7, 3.7], (meters) =>
        cragRockTexture({ seed: 772, color: hex('#8b8371'), stain: hex('#54492f'), wetness: 0.35, meters }),
    ),
    cragDark: laidAt([3.7, 3.7], (meters) =>
        cragRockTexture({ seed: 773, color: hex('#454b4d'), stain: hex('#22342c'), wetness: 0.7, meters }),
    ),
    cragMoss: laidAt([1.8, 1.8], (meters) =>
        photoGroundTexture({ seed: 774, color: hex('#3c4a24'), meters, ground: 'grass' }),
    ),
    cragTurf: laidAt([1.8, 1.8], (meters) =>
        photoGroundTexture({ seed: 775, color: hex('#6a5a2c'), meters, ground: 'forestFloor' }),
    ),
    cragFern: laidAt([1.8, 1.8], (meters) =>
        photoGroundTexture({ seed: 776, color: hex('#2c4430'), meters, ground: 'grass' }),
    ),
    plankOld: laidAt([1.6, 1], (meters) =>
        plankTexture({
            seed: 167,
            color: hex('#6e6048'),
            boards: 4,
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

/** A cliff of the crags' grey rock, laid larger, and the moss on it in wide patches, so that no pattern shows over so great a face. */
const outcrop = {
    kind: 'standard',
    textures: textures.cragRock.textures,
    repeatMeters: [7.3, 7.3],
    patches: { cover: 0.24, meters: 3.4, amount: 0.7, color: '#3a4a26' },
    normalScale: 1.8,
} as const satisfies MaterialSpec;

/** Bare rock: sandstone canyons cut by water long gone, and the dark, wet stone of caves. */
export const rockMaterials = {
    canyonRock: { kind: 'standard', ...textures.canyonRock, normalScale: 1.4, beds: 0.5 },
    canyonRockPale: { kind: 'standard', ...textures.canyonRockPale, normalScale: 1.3, beds: 0.58 },
    canyonSand,
    /** Sun falling into a slot canyon, gold with the dust and the sandstone it glances off. */
    canyonSunShaft: { kind: 'volume', color: '#ffd29a', intensity: 0.16, daylight: true },
    /** Sun standing in the damp air of a wood, pale green-gold, for as long as the cloud is parted. */
    woodSunShaft: { kind: 'volume', color: '#e6e2a8', intensity: 0.17, daylight: true, fleeting: true },
    caveRock: {
        kind: 'standard',
        ...textures.caveRock,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#3a2f26' },
        normalScale: 1.5,
    },
    caveRockWet: {
        kind: 'standard',
        ...textures.caveRockWet,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#263028' },
        normalScale: 1.4,
        condensation: 0.6,
    },
    caveFloor: {
        kind: 'standard',
        ...textures.caveFloor,
        reflection: { intensity: 0.3 },
    },
    /** Stones laid dry in the walls of a hut. */
    fieldStone: { kind: 'standard', ...textures.fieldStone, normalScale: 1.4 },
    /** The floor and the gables of a cabin, worn by one pair of boots. */
    cabinBoards: { kind: 'standard', ...textures.cabinBoards },
    /** The crags of the woods: grey and streaked with moss, pale among the birches, blue-black under the ferns. */
    cragRock: {
        kind: 'standard',
        ...textures.cragRock,
        patches: { cover: 0.1, meters: 1.3, amount: 0.6, color: '#3a4a26' },
        normalScale: 1.6,
    },
    /** The rock a deep place lies in: its face in open country, and what of it stands over the land there (`buildLandOver`). */
    outcropRock: outcrop,
    outerRock: { ...outcrop, outside: true },
    cragPale: {
        kind: 'standard',
        ...textures.cragPale,
        patches: { cover: 0.08, meters: 1.3, amount: 0.5, color: '#6a5a2c' },
        normalScale: 1.6,
    },
    cragDark: {
        kind: 'standard',
        ...textures.cragDark,
        patches: { cover: 0.1, meters: 1.3, amount: 0.6, color: '#2c4430' },
        normalScale: 1.6,
        condensation: 0.35,
    },
    /** What grows on the ledges of each: moss, dry turf and leaf, and a dark mat under the ferns. */
    cragMoss: { kind: 'standard', ...textures.cragMoss, footstep: 'grass' },
    cragTurf: { kind: 'standard', ...textures.cragTurf, footstep: 'grass' },
    cragFern: { kind: 'standard', ...textures.cragFern, footstep: 'grass' },
    canyonRockViolet: {
        kind: 'standard',
        ...textures.canyonRockViolet,
        beds: 0.56,
        normalScale: 1.4,
    },
    canyonRockBuff: { kind: 'standard', ...textures.canyonRockBuff, normalScale: 1.3, beds: 0.35 },
    caveLimestone: {
        kind: 'standard',
        ...textures.caveLimestone,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#8a6a46' },
        normalScale: 1.4,
        condensation: 0.5,
    },
    caveBasalt: {
        kind: 'standard',
        ...textures.caveBasalt,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#4a3a30' },
        normalScale: 1.6,
    },
    /** Calcite poured smooth over stone, rippled, cream and rose. */
    flowstone: {
        kind: 'standard',
        textures: textures.flowstone,
        repeatMeters: [2.5, 2.5],
        normalScale: 1.2,
        footstep: 'concrete',
        translucency: { color: '#e8d4b8', wrap: 0.25 },
    },
    /** Stone painted with ochre and chalk marks. */
    pictograph: { kind: 'standard', textures: textures.pictograph, repeatMeters: [4, 4] },
    /** Dark droppings and dust under a roost. */
    guano: {
        kind: 'standard',
        textures: textures.guano,
        patches: { cover: 0.18, meters: 0.5, amount: 0.4, color: '#a29c8e' },
        repeatMeters: [2, 2],
        footstep: 'gravel',
    },
    /** Fine pale sand on the shore of a dark lake. */
    caveSand: { kind: 'standard', ...textures.caveSand, footstep: 'sand' },
    /** Timber of a mine: dark with damp, split along the grain. */
    minePlank: { kind: 'standard', ...textures.minePlank },
    /** Rails, bolts and a cart's body, brown with rust. */
    railIron: { ...plain('#4a3426', 0.8, 0.6) },
    /** A crystal that lights from within, cold and blue-white. */
    crystalGlow: glow('#6cc2ff', 0.85),
    /** A crystal that lights from within, violet. */
    crystalViolet: glow('#a36bff', 0.95),
    /** Quartz: clear, pale, throwing back what light there is. */
    crystalClear: { kind: 'glass', color: '#dfeaf2', opacity: 0.55 },
    /** Dried ochre and chalk for painted marks. */
    ochre: plain('#8a3a22', 0.95),
    /** Hanging garden moss: wet green. */
    seepMoss: { ...plain('#3f6a2a', 0.8), sway: 0.04 },
    /** The canyon's river and its rock pools: jade, too deep between the walls to mirror more than a seam of sky. */
    canyonWater: { kind: 'water', color: '#1f8f7c', clarity: 0.42, sky: '#4c8f8c' },
    /** Planks of a bridge no one has mended: grey, split and dry. */
    plankOld: { kind: 'standard', ...textures.plankOld },
    /** Rope gone stiff and the colour of straw. */
    rope: plain('#8a7650', 0.95),
    /** Wood bleached white by years of sun. */
    bleachedWood: plain('#cfc3ad', 0.9),
    /** Water pooled in the dark, still and black, clear only close to. */
    caveWater: { kind: 'water', color: '#12232a', clarity: 0.6, sky: '#1d2b30' },
    /** What has come up into tunnels and caves and stayed: black, and nobody sees what they are walking on. */
    blackFlood: {
        kind: 'water',
        color: '#070b0c',
        clarity: -0.5,
        sky: '#0a0e10',
        mirrorsRoom: true,
        film: { scum: '#6d6a5b', silt: '#23251f', amount: 0.4 },
    },
    /** The sea where it has come indoors and stayed: green-black, a drowned floor just made out through it. */
    drownedSea: {
        kind: 'water',
        color: '#0b1512',
        clarity: -0.4,
        sky: '#0d1413',
        mirrorsRoom: true,
        drains: true,
        film: { scum: '#8a866c', silt: '#3b3d2b', amount: 0.7 },
    },
    /** Faint blue-green glow of something living on the rock. */
    glowMoss: glow('#6fffd0', 0.9),
    /** A glow-worm on a cave's roof, blue as a star. */
    glowWorm: glow('#8fe6ff', 5),
    /** Tubes burning under the water of a cave's pool, where nothing should be alight: blue, aqua and green. */
    poolGlow: glow('#2f8dff', 5),
    poolGlowAqua: glow('#38dcec', 5),
    poolGlowJade: glow('#3df0a4', 5),
    /** A pool with light in it: clear to its bed. */
    caveWaterLit: { kind: 'water', color: '#2fb3bd', clarity: 0.72, sky: '#1d2b30' },
    /** The bed and rim of a pool with light in it, the ripples of the light playing on them. */
    caveBedLit: {
        kind: 'standard',
        ...textures.caveRock,
        normalScale: 1.4,
        caustics: { waterLevel: worldConfig.waterLevel, intensity: 1.3 },
    },
    /** The coloured glass of the floodlights in a cave once shown to visitors. */
    showRose: glow('#ff4f86', 5),
    showJade: glow('#3dffa6', 4),
    showAmber: glow('#ff9d3a', 5),
    showBlue: glow('#3f78ff', 5),
    /** A miner's caged work lamp. */
    workLamp: glow('#ffd08a', 6),
    /** Dripstone: wet calcite ringed where it grew, stained amber and rose. */
    dripstone: {
        kind: 'standard',
        textures: textures.dripstone,
        patches: { cover: 0.25, meters: 0.35, amount: 0.4, color: '#8a5a30' },
        repeatMeters: [0.7, 1.4],
        normalScale: 1.1,
        translucency: { color: '#d8c8aa', wrap: 0.25 },
    },
} as const satisfies Record<string, MaterialSpec>;
