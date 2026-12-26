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
        petals: [hex('#ffffff'), hex('#f4f7dc')],
    });

/** Tufts of one flower, its heads in the shades of `heads`. */
const flowersOf = (seed: number, ...heads: string[]) =>
    recipe(() => flowerTuftTexture({ seed, color: hex('#3c6623'), heads: [heads.map((head) => hex(head))] }));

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
    poppyTuft: flowersOf(9606, '#d7191c', '#e8302a', '#c9141e', '#ff5a4f'),
    cornflowerTuft: flowersOf(9610, '#2f55dc', '#4a75f0', '#2542b8'),
    daisyTuft: flowersOf(9611, '#ffffff', '#f7f4ea'),
    lavenderTuft: flowersOf(9612, '#8a5fd0', '#a98be6', '#7446bd'),
    buttercupTuft: flowersOf(9613, '#ffd21f', '#f7bd12', '#ffe25a'),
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

/** Flowers over open hills, as bright from the shaded side as from the sunny one. */
const flowers = { ...tuft, litFromAbove: true } satisfies Partial<MaterialSpec>;

const skyGlass = (color: string, opacity: number) =>
    ({
        kind: 'glass',
        color,
        opacity,
        reflection: { intensity: 0.8 },
        overSky: true,
        footstep: 'tile',
    }) satisfies MaterialSpec;

const heavenWhite = {
    ...plain('#e8e5e0', 0.2),
    clearcoat: { amount: 0.8, roughness: 0.08 },
} satisfies MaterialSpec;

/**
 * Heaven: hills of flowering grass and pale paths, glossy white walls standing in them, ways of white stone
 * and of glass high over the hills, and a rainbow over it all.
 */
export const heavenMaterials = {
    heavenLawn: lawn,
    heavenLawnFringe: fringe(lawn, lawnSurface, 9607),
    /** The same lawn where it lies over a deep place, whose own dark never reaches it. */
    aloftLawn: { ...lawn, outside: true },
    heavenPath: { kind: 'standard', ...textures.heavenPath, footstep: 'gravel' },
    /** Smooth white render glazed like porcelain, as the walls that stand in the flowers. */
    heavenWhite,
    /** The same white on the outside of the player's home, where it hangs over the clouds. */
    aloftWhite: { ...heavenWhite, outside: true },
    skyPaving: {
        kind: 'standard',
        textures: textures.skyPaving,
        repeatMeters: [3, 3],
        normalScale: 0.25,
        footstep: 'tile',
        reflection: { intensity: 0.5 },
    },
    /** Thick glass paving the ways over the clouds, the sky showing through it and shining off it: fair, then fallen. */
    skyGlass: skyGlass('#a9ece2', 0.34),
    skyGlassRose: skyGlass('#ffb3cf', 0.36),
    skyGlassAmber: skyGlass('#ffd68f', 0.36),
    skyGlassViolet: skyGlass('#c3b0ff', 0.38),
    skyGlassRuby: skyGlass('#c4162a', 0.5),
    skyGlassSmoke: skyGlass('#2a1c26', 0.58),
    /** What the dream leaves about those ways: hands and birds of glossy black, eyes with a clear blue iris. */
    dreamInk: { ...plain('#0a090c', 0.22), clearcoat: { amount: 0.9, roughness: 0.06 } },
    dreamIris: { ...plain('#2a86c8', 0.15), clearcoat: { amount: 1, roughness: 0.04 } },
    flowerTuft: { ...tuft, textures: textures.flowerTuft },
    /** One flower to a field of the Flower Hills (`design/flowerFields.ts`). */
    poppyTuft: { ...flowers, textures: textures.poppyTuft },
    cornflowerTuft: { ...flowers, textures: textures.cornflowerTuft },
    daisyTuft: { ...flowers, textures: textures.daisyTuft },
    lavenderTuft: { ...flowers, textures: textures.lavenderTuft },
    buttercupTuft: { ...flowers, textures: textures.buttercupTuft },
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
    /** Candles burning along a rail, in heaven and where it has fallen. */
    heavenFlame: { kind: 'flame', color: '#fff4d6', luminance: 6 },
    bloodFlame: { kind: 'flame', color: '#ff2a18', luminance: 6 },
    rainbowRed: { kind: 'volume', color: '#ff3b3b', intensity: 0.5, daylight: true },
    rainbowOrange: { kind: 'volume', color: '#ff9a2e', intensity: 0.5, daylight: true },
    rainbowYellow: { kind: 'volume', color: '#ffe93b', intensity: 0.5, daylight: true },
    rainbowGreen: { kind: 'volume', color: '#4ee06a', intensity: 0.45, daylight: true },
    rainbowBlue: { kind: 'volume', color: '#3b8bff', intensity: 0.5, daylight: true },
    rainbowViolet: { kind: 'volume', color: '#9a5bff', intensity: 0.5, daylight: true },
} as const satisfies Record<string, MaterialSpec>;
