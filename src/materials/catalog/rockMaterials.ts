import { type MaterialSpec, recipe } from '../materialSpec';
import { gravelTexture, sandTexture } from '../textures/groundTextures';
import { plankTexture } from '../textures/patternTextures';
import { strataTexture } from '../textures/stoneTextures';
import { glow, hex, plain } from './helpers';

const textures = {
    canyonRock: recipe(() => strataTexture({ seed: 161, color: hex('#b06a3c'), band: hex('#7c3a22'), beds: 9 })),
    canyonRockPale: recipe(() => strataTexture({ seed: 162, color: hex('#c99a6c'), band: hex('#a0603a'), beds: 6 })),
    canyonSand: recipe(() => sandTexture({ seed: 163, color: hex('#b98058') })),
    caveRock: recipe(() =>
        strataTexture({ seed: 164, color: hex('#4a443d'), band: hex('#2c2824'), beds: 5, wetness: 0.4 }),
    ),
    caveRockWet: recipe(() =>
        strataTexture({ seed: 165, color: hex('#3d3a34'), band: hex('#242a26'), beds: 4, wetness: 0.9 }),
    ),
    caveFloor: recipe(() => gravelTexture({ seed: 166, color: hex('#4a4540') })),
    plankOld: recipe(() => plankTexture({ seed: 167, color: hex('#6e6048'), boards: 1, gap: 0.03, contrast: 0.3 })),
};

/** Bare rock: sandstone canyons cut by water long gone, and the dark, wet stone of caves. */
export const rockMaterials = {
    canyonRock: { kind: 'standard', textures: textures.canyonRock, repeatMeters: [6, 4.5], normalScale: 1.4 },
    canyonRockPale: { kind: 'standard', textures: textures.canyonRockPale, repeatMeters: [5, 3.5], normalScale: 1.3 },
    canyonSand: { kind: 'standard', textures: textures.canyonSand, repeatMeters: [3, 3] },
    caveRock: { kind: 'standard', textures: textures.caveRock, repeatMeters: [4, 3], normalScale: 1.5 },
    caveRockWet: {
        kind: 'standard',
        textures: textures.caveRockWet,
        repeatMeters: [4, 3],
        normalScale: 1.4,
        condensation: 0.6,
    },
    caveFloor: {
        kind: 'standard',
        textures: textures.caveFloor,
        repeatMeters: [2.2, 2.2],
        reflection: { intensity: 0.3 },
    },
    /** Rainwater left standing in a rock basin, tea-dark and still. */
    canyonWater: { kind: 'water', color: '#2f4640', clarity: 0.5 },
    /** Planks of a bridge no one has mended: grey, split and dry. */
    plankOld: { kind: 'standard', textures: textures.plankOld, repeatMeters: [0.25, 1.2] },
    /** Rope gone stiff and the colour of straw. */
    rope: plain('#8a7650', 0.95),
    /** Wood bleached white by years of sun. */
    bleachedWood: plain('#cfc3ad', 0.9),
    /** Water pooled in the dark, still and black, clear only close to. */
    caveWater: { kind: 'water', color: '#12232a', clarity: 0.6 },
    /** Faint blue-green glow of something living on the rock. */
    glowMoss: glow('#6fffd0', 1.8),
    /** A miner's caged work lamp. */
    workLamp: glow('#ffd08a', 6),
    /** Dripstone: pale, wet calcite. */
    dripstone: { ...plain('#9c9485', 0.4), translucency: { color: '#e0d6c0', wrap: 0.3 } },
} as const satisfies Record<string, MaterialSpec>;
