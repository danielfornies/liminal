import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import { flowerLawnTexture, flowerTuftTexture } from '../textures/heavenTextures';
import { marbleTexture } from '../textures/stoneTextures';
import { leafClusterTexture } from '../textures/wildTextures';
import { fringe, glow, hex, laidAt, plain } from './helpers';

const lawnSurface = () =>
    flowerLawnTexture({
        seed: 9601,
        color: hex('#5fa83a'),
        petals: [hex('#ff6f91'), hex('#ffffff'), hex('#ffd23f'), hex('#b388ff'), hex('#ff4d4d')],
    });

const textures = {
    heavenLawn: recipe(lawnSurface),
    heavenPath: laidAt([2, 2], (meters) =>
        photoGroundTexture({ seed: 9602, color: hex('#efe2c4'), meters, ground: 'gravel' }),
    ),
    skyPaving: recipe(() =>
        marbleTexture({ seed: 9603, base: hex('#ebe7df'), vein: hex('#d8c8a6'), alternate: hex('#e3ddd2'), slabs: 2 }),
    ),
    flowerTuft: recipe(() =>
        flowerTuftTexture({
            seed: 9605,
            color: hex('#3f6a24'),
            heads: [
                [hex('#ff4d6d'), hex('#ff8fab')],
                [hex('#ffffff'), hex('#ffe066')],
                [hex('#b388ff'), hex('#7aa8ff')],
                [hex('#ff9f43'), hex('#ffd23f')],
            ],
        }),
    ),
    blossomPink: recipe(() => leafClusterTexture({ seed: 9608, color: hex('#e68aae'), tip: hex('#ffe3ef') })),
    poppyTuft: recipe(() =>
        flowerTuftTexture({
            seed: 9606,
            color: hex('#3a6422'),
            heads: [
                [hex('#d7191c')],
                [hex('#e8302a'), hex('#b5121b')],
                [hex('#f03b20')],
                [hex('#c9141e'), hex('#ff5a4f')],
            ],
        }),
    ),
};

const lawn = {
    kind: 'standard',
    textures: textures.heavenLawn,
    repeatMeters: [2.4, 2.4],
    patches: { cover: 0.2, meters: 1.2, amount: 0.45, color: '#9ccf4a' },
    footstep: 'grass',
} satisfies StandardSpec;

const tuft = {
    kind: 'standard',
    repeatMeters: [1, 1],
    cutout: true,
    sway: 0.16,
    castShadow: false,
} satisfies Partial<MaterialSpec>;

/**
 * Heaven: hills of flowering grass and pale paths, glossy white walls standing in them, ways of white stone
 * and of glass high over the hills, and a rainbow over it all.
 */
export const heavenMaterials = {
    heavenLawn: lawn,
    heavenLawnFringe: fringe(lawn, lawnSurface, 9607),
    heavenPath: { kind: 'standard', ...textures.heavenPath, footstep: 'gravel' },
    /** Smooth white render glazed like porcelain, as the walls that stand in the flowers. */
    heavenWhite: { ...plain('#e8e5e0', 0.2), clearcoat: { amount: 0.8, roughness: 0.08 } },
    skyPaving: {
        kind: 'standard',
        textures: textures.skyPaving,
        repeatMeters: [3, 3],
        normalScale: 0.25,
        footstep: 'tile',
        reflection: { intensity: 0.5 },
    },
    /** Thick glass paving a way over the clouds, green-blue at heart, the sky showing through it and shining off it. */
    skyGlass: { kind: 'glass', color: '#bfe8e0', opacity: 0.4, reflection: { intensity: 0.8 } },
    flowerTuft: { ...tuft, textures: textures.flowerTuft },
    poppyTuft: { ...tuft, textures: textures.poppyTuft },
    signGreen: { ...plain('#1d9a52', 0.35), clearcoat: { amount: 0.6, roughness: 0.1 } },
    sunflowerPetal: { ...plain('#f6b80f', 0.7), translucency: { color: '#ffd24a', wrap: 0.5 }, sway: 0.08 },
    sunflowerHeart: plain('#4a2a10', 0.9),
    sunflowerStalk: { ...plain('#4f7d26', 0.75), sway: 0.06 },
    /** Pink blossom on the trees of the hills, and the shaded heart of each spray. */
    blossomPink: { ...tuft, sway: 0.2, textures: textures.blossomPink, translucency: { color: '#ffd6e6', wrap: 0.7 } },
    blossomPinkShade: { ...plain('#c98aa2', 0.8), sway: 0.2 },
    /** A gate of light where a stair runs out into the sky. */
    heavenGlow: glow('#fff4d6', 6),
    /** The lamps and gates of hell on earth, burning the red of blood. */
    bloodGlow: glow('#ff2a18', 6),
    rainbowRed: { kind: 'volume', color: '#ff3b3b', intensity: 0.5, daylight: true },
    rainbowOrange: { kind: 'volume', color: '#ff9a2e', intensity: 0.5, daylight: true },
    rainbowYellow: { kind: 'volume', color: '#ffe93b', intensity: 0.5, daylight: true },
    rainbowGreen: { kind: 'volume', color: '#4ee06a', intensity: 0.45, daylight: true },
    rainbowBlue: { kind: 'volume', color: '#3b8bff', intensity: 0.5, daylight: true },
    rainbowViolet: { kind: 'volume', color: '#9a5bff', intensity: 0.5, daylight: true },
} as const satisfies Record<string, MaterialSpec>;
