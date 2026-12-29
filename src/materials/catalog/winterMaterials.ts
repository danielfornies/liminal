import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import { iceTexture } from '../textures/iceTextures';
import { cragRockTexture } from '../textures/rockTextures';
import { grassTuftTexture } from '../textures/wildTextures';
import { plankTexture } from '../textures/woodTextures';
import { glow, hex, laidAt, plain } from './helpers';

/** Powder snow, painted again for the ragged fringe it lays over the ground beside it. */
const winterSnowMeters: Vec2 = [4, 4];
const winterSnowSurface = () =>
    photoGroundTexture({
        seed: 9101,
        color: hex('#dde5ef'),
        meters: winterSnowMeters,
        ground: 'snow',
        patch: 1.4,
        roughness: 0.8,
        contrast: 0.55,
    });

const textures = {
    winterSnow: recipe(winterSnowSurface),
    frostTuft: recipe(() => grassTuftTexture({ seed: 9110, color: hex('#9a8c6c'), tip: hex('#e6dfcb') })),
    troddenSnow: laidAt([3, 3], (meters) =>
        photoGroundTexture({
            seed: 9102,
            color: hex('#c6cfdb'),
            meters,
            ground: 'troddenSnow',
            patch: 1.5,
            turned: false,
            roughness: 0.75,
            contrast: 0.8,
        }),
    ),
    frostRock: laidAt([3.7, 3.7], (meters) =>
        cragRockTexture({ seed: 9103, color: hex('#555d68'), stain: hex('#2c333d'), wetness: 0.3, meters }),
    ),
    frostRockBlack: laidAt([3.7, 3.7], (meters) =>
        cragRockTexture({ seed: 9104, color: hex('#33373f'), stain: hex('#1c2026'), wetness: 0.55, meters }),
    ),
    frostRockPale: laidAt([3.7, 3.7], (meters) =>
        cragRockTexture({ seed: 9105, color: hex('#80828a'), stain: hex('#4f4a50'), wetness: 0.2, meters }),
    ),
    riverIce: laidAt([5, 5], (meters) =>
        iceTexture({ seed: 9106, deep: hex('#1d4250'), pale: hex('#9fc0cc'), meters }),
    ),
    blackIce: laidAt([6, 6], (meters) =>
        iceTexture({ seed: 9107, deep: hex('#0a171f'), pale: hex('#6f8f9c'), meters }),
    ),
    crevasseIce: laidAt([4, 6], (meters) =>
        iceTexture({ seed: 9109, deep: hex('#2b6078'), pale: hex('#a9cbd8'), meters }),
    ),
    cabinLog: laidAt([2.2, 0.45], (meters) =>
        plankTexture({
            seed: 9108,
            color: hex('#6b5742'),
            boards: 1,
            gap: 0.02,
            contrast: 0.45,
            wood: 'weatheredWood',
            meters,
        }),
    ),
};

const winterSnow = {
    kind: 'standard',
    textures: textures.winterSnow,
    repeatMeters: winterSnowMeters,
    normalScale: 0.9,
    // Hollows the wind has scoured to an older, bluer crust.
    patches: { cover: 0.2, meters: 2.6, amount: 0.5, color: '#a9bdd4', roughness: -0.14 },
    snow: 'never',
} satisfies StandardSpec;

/** The far north: snow, ice and frozen rock, and what little was built there. */
export const winterMaterials = {
    winterSnow,
    /** Snow trodden into a way by boots that went before. */
    troddenSnow: { kind: 'standard', ...textures.troddenSnow, normalScale: 1.2, footstep: 'snow', snow: 'never' },
    frostRock: {
        kind: 'standard',
        ...textures.frostRock,
        patches: { cover: 0.12, meters: 1.4, amount: 0.5, color: '#8d9db0' },
        normalScale: 1.7,
    },
    frostRockBlack: {
        kind: 'standard',
        ...textures.frostRockBlack,
        patches: { cover: 0.1, meters: 1.6, amount: 0.45, color: '#6c7f95' },
        normalScale: 1.7,
    },
    frostRockPale: {
        kind: 'standard',
        ...textures.frostRockPale,
        patches: { cover: 0.1, meters: 1.2, amount: 0.5, color: '#4c4a55' },
        normalScale: 1.7,
    },
    /** A river stopped in its bed: blue-green and cracked through, the snow blown off most of it. */
    riverIce: {
        kind: 'standard',
        ...textures.riverIce,
        normalScale: 0.6,
        reflection: { intensity: 0.7 },
        translucency: { color: '#3f8fa0', wrap: 0.3 },
        footstep: 'ice',
        snow: 'thin',
    },
    /** Deep, clear ice with nothing but dark under it. */
    blackIce: {
        kind: 'standard',
        ...textures.blackIce,
        normalScale: 0.4,
        reflection: { intensity: 1 },
        footstep: 'ice',
        snow: 'thin',
    },
    /** Water frozen as it fell: icicles, and the great blue columns of an icefall. */
    fallIce: {
        ...plain('#8fbccb', 0.14),
        translucency: { color: '#5fb6cc', wrap: 0.7 },
    },
    fallIceDeep: {
        ...plain('#3f7f95', 0.2),
        translucency: { color: '#2f8fae', wrap: 0.7 },
    },
    /** Ice clear enough to see what is held in it. */
    clearIce: { kind: 'glass', color: '#8fc2d4', opacity: 0.4 },
    /** The heart of old ice, holding the light of a day long gone. */
    iceGlow: glow('#5fc8ff', 0.8),
    /** The round logs of a cabin, greyed outside and dark with smoke within. */
    cabinLog: { kind: 'standard', ...textures.cabinLog },
    cabinChink: plain('#5f5646', 0.98),
    tentCanvas: plain('#8f8369', 0.95),
    /** Cast iron with a fire in it, and what shows of the fire. */
    stoveIron: plain('#22211f', 0.55, 0.5),
    stoveFire: glow('#ff7a26', 9),
    lampWindow: glow('#ffb35c', 3.2),
    /** The skin of an aeroplane that did not reach where it was going. */
    planeSkin: plain('#aeb4b8', 0.42, 0.55),
    planeRed: plain('#a8332a', 0.5, 0.2),
    flareLight: glow('#ff3a2a', 16),
    /** The walls of a crevasse: blue all the way down. */
    crevasseIce: {
        kind: 'standard',
        ...textures.crevasseIce,
        normalScale: 1.1,
        translucency: { color: '#4f9dbb', wrap: 0.6 },
        reflection: { intensity: 0.5 },
        snow: 'thin',
    },
    /** Straw left standing from a summer nobody remembers, bleached and rimed. */
    frostTuft: {
        kind: 'standard',
        textures: textures.frostTuft,
        repeatMeters: [1, 1],
        cutout: true,
        sway: 0.14,
        castShadow: false,
        snow: 'never',
    },
    /** Shadow lying in a print. */
    snowShade: { ...plain('#8fa3bd', 0.9), snow: 'never' },
    hotSpringWater: { kind: 'water', color: '#3f9c98', clarity: 0.55 },
    charBlack: plain('#17140f', 0.97),
    /** The eyes of a wolf cut from stone (`props/wolfEyes.ts`), from the hot heart of them out to their rims, as a coal shows through ash. */
    emberHeart: glow('#ff4a0c', 1.7),
    emberEye: glow('#ff0e06', 0.6),
    emberRim: glow('#ff0e06', 0.18),
    crowBlack: plain('#0d0e12', 0.55),
    bootLeather: plain('#3a2a1c', 0.7),
    woolRed: plain('#7e2a26', 0.98),
    furPale: plain('#b3a896', 1),
} as const satisfies Record<string, MaterialSpec>;
