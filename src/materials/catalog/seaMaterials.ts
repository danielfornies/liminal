import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture, rippledSandTexture } from '../textures/groundTextures';
import type { PhotoName } from '../textures/photoCatalog';
import { cragRockTexture } from '../textures/rockTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

/** A shore's ground, painted again for the ragged fringe it lays over the ground beside it. */
const shoreGround = (seed: number, color: `#${string}`, ground: PhotoName, meters: Vec2, contrast = 0.8) => {
    const surface = () => photoGroundTexture({ seed, color: hex(color), meters, ground, contrast });
    return { surface, textures: recipe(surface), meters };
};

const beach = shoreGround(12201, '#b9ae97', 'sand', [3.2, 3.2]);
const black = shoreGround(12202, '#34322f', 'sand', [2.8, 2.8], 1.1);
const shingle = shoreGround(12203, '#6d6c69', 'gravel', [2.4, 2.4], 1.15);
const silt = shoreGround(12214, '#6a6555', 'soil', [3.4, 3.4], 0.45);
const ripplesMeters: Vec2 = [3.6, 3.6];
const ripplesSurface = () =>
    rippledSandTexture({ seed: 12215, color: hex('#a39a84'), meters: ripplesMeters, crests: 17 });

const beachSand = {
    kind: 'standard',
    textures: beach.textures,
    repeatMeters: beach.meters,
    // Lines of dark weed and grit the tides left.
    patches: { cover: 0.16, meters: 1.6, amount: 0.4, color: '#6f6653', roughness: -0.05 },
    footstep: 'sand',
} satisfies StandardSpec;
const blackSand = {
    kind: 'standard',
    textures: black.textures,
    repeatMeters: black.meters,
    patches: { cover: 0.2, meters: 1.3, amount: 0.5, color: '#111010', roughness: -0.2 },
    footstep: 'sand',
} satisfies StandardSpec;
const seaShingle = {
    kind: 'standard',
    textures: shingle.textures,
    repeatMeters: shingle.meters,
    patches: { cover: 0.2, meters: 1.1, amount: 0.45, color: '#3c4038', roughness: -0.15 },
    footstep: 'gravel',
} satisfies StandardSpec;
const seaRipples = {
    kind: 'standard',
    textures: recipe(ripplesSurface),
    repeatMeters: ripplesMeters,
    patches: { cover: 0.18, meters: 2.3, amount: 0.4, color: '#5a5a46' },
    footstep: 'sand',
} satisfies StandardSpec;
const seaSilt = {
    kind: 'standard',
    textures: silt.textures,
    repeatMeters: silt.meters,
    patches: { cover: 0.3, meters: 1.9, amount: 0.45, color: '#3a3b2c' },
    footstep: 'sand',
} satisfies StandardSpec;

/** The ooze at the bottom: all that ever sank, ground to something as fine and pale as ash. */
const ooze = shoreGround(12221, '#8b887d', 'soil', [4.1, 4.1], 0.35);
const abyssSilt = {
    kind: 'standard',
    textures: ooze.textures,
    repeatMeters: ooze.meters,
    patches: { cover: 0.24, meters: 2.7, amount: 0.4, color: '#4c4a44' },
    footstep: 'sand',
} satisfies StandardSpec;

const frond = { kind: 'standard', roughness: 0.7, sway: 0.9, thin: true, castShadow: false } satisfies StandardSpec;

/** The coast: its beaches, what the sea has eaten at, and what lies under it. */
export const seaMaterials = {
    beachSand,
    blackSand,
    seaShingle,
    /** Sand under the sea, combed into ripples. */
    seaRipples,
    /** The mud that settles over everything down there. */
    seaSilt,
    /** The road of a street the sea came up, its stones furred over. */
    drownedAsphalt: {
        kind: 'standard',
        ...laidAt([3.1, 3.1], (meters) =>
            photoGroundTexture({ seed: 12218, color: hex('#73736e'), meters, ground: 'asphalt', contrast: 1.2 }),
        ),
        patches: { cover: 0.34, meters: 1.4, amount: 0.6, color: '#3a3d2a' },
        footstep: 'concrete',
    },
    /** The coast road, sand blown over it in drifts. */
    coastAsphalt: {
        kind: 'standard',
        ...laidAt([3.1, 3.1], (meters) =>
            photoGroundTexture({ seed: 12221, color: hex('#2e2f32'), meters, ground: 'asphalt', contrast: 1.1 }),
        ),
        patches: { cover: 0.16, meters: 2.6, amount: 0.4, color: '#6d6552' },
        puddles: true,
        // The wind off the sea keeps it all but clear.
        snow: 'thin',
        footstep: 'concrete',
    },
    /** Flagstones under the sea, mud in their joints and weed on their faces. */
    drownedPaving: {
        kind: 'standard',
        textures: tiles({
            seed: 12219,
            size: 1024,
            columns: 4,
            rows: 6,
            staggered: true,
            swatches: swatches(['#7d7b70', 4], ['#6f6e64', 3], ['#8a8677', 2], ['#5c5d53', 1]),
            groutWidth: 0.05,
            roughnessRange: [0.7, 0.95],
            bevelWidth: 0.05,
            grout: grout('#3d3b30', 0.95),
        }),
        repeatMeters: [3.2, 3.2],
        patches: { cover: 0.36, meters: 1.2, amount: 0.65, color: '#3f432e' },
        footstep: 'concrete',
    },
    /** The tiles of a drowned pool, some of them gone. */
    drownedTile: {
        kind: 'standard',
        textures: tiles({
            seed: 12220,
            size: 1024,
            columns: 12,
            rows: 12,
            swatches: swatches(['#8fb0a8', 5], ['#7ea39d', 4], ['#a5bfb4', 3], ['#48483c', 1]),
            groutWidth: 0.06,
            roughnessRange: [0.35, 0.8],
            bevelWidth: 0.03,
            grout: grout('#4a4a3c', 0.95),
        }),
        repeatMeters: [1.8, 1.8],
        patches: { cover: 0.4, meters: 0.9, amount: 0.7, color: '#454832' },
        footstep: 'tile',
    },
    /** The ocean face of a sea wall: cast between boards, streaked down by the rain and stained up by the tide. */
    seaConcrete: {
        kind: 'standard',
        ...laidAt([4.2, 3.6], (meters) =>
            boardFormedConcreteTexture({ seed: 12204, color: hex('#7d7b75'), boards: 3, meters }),
        ),
        patches: { cover: 0.26, meters: 2.6, amount: 0.5, color: '#3a3d38', roughness: -0.1 },
        solid: { pattern: 'runs', color: '#2b2b27', scale: 0.12, amount: 0.65 },
        footstep: 'concrete',
    },
    /** Sea cliffs, black with wet. */
    seaRock: {
        kind: 'standard',
        ...laidAt([3.7, 3.7], (meters) =>
            cragRockTexture({ seed: 12205, color: hex('#5a5852'), stain: hex('#22261f'), wetness: 0.6, meters }),
        ),
        footstep: 'concrete',
    },
    /** What the sea carved, or what was carved and left to it: stone gone green and pitted. */
    drownedStone: {
        kind: 'standard',
        ...laidAt([1.9, 1.9], (meters) =>
            cragRockTexture({ seed: 12206, color: hex('#7a8078'), stain: hex('#2f3b33'), wetness: 0.35, meters }),
        ),
        patches: { cover: 0.4, meters: 0.7, amount: 0.6, color: '#2c3a2c' },
        footstep: 'concrete',
    },
    /** A bronze the sea has had for a hundred years: green where it is bare, brown where it has bled, weed over both. */
    drownedBronze: {
        kind: 'standard',
        ...laidAt([1.3, 1.3], (meters) =>
            cragRockTexture({ seed: 12207, color: hex('#5c7d6d'), stain: hex('#5a3a22'), wetness: 0.5, meters }),
        ),
        patches: { cover: 0.42, meters: 0.55, amount: 0.75, color: '#29381d', roughness: 0.1 },
        footstep: 'metal',
    },
    /** The plates of an iron ship, blistered and streaked with rust. */
    wreckIron: {
        kind: 'standard',
        ...laidAt([2.3, 2.3], (meters) =>
            cragRockTexture({ seed: 12208, color: hex('#6b4029'), stain: hex('#2a1d18'), wetness: 0.3, meters }),
        ),
        patches: { cover: 0.35, meters: 1.1, amount: 0.7, color: '#2b3420' },
        footstep: 'metal',
    },
    /** Iron eaten through by salt. */
    seaRust: {
        ...plain('#5b3a28', 0.95),
        patches: { cover: 0.4, meters: 0.5, amount: 0.7, color: '#2a211d' },
        footstep: 'metal',
    },
    /** Ribbons of weed, leaning with the swell. */
    kelp: { ...frond, color: '#3d3a1c' },
    kelpDark: { ...frond, color: '#241f12' },
    /** Grass that grows under the sea, where the light still reaches the bed. */
    seaGrass: { ...frond, color: '#2c3b1e', sway: 0.5 },
    /** The stems of coral that grows in fans, dull red, yellow or bone, and dark where the light has gone out of them. */
    seaFanRed: plain('#5e2622', 0.85),
    seaFanPale: plain('#8d7f5c', 0.85),
    /** Pipes of sponge, and the dark in them. */
    spongeOchre: plain('#7d6436', 0.95),
    spongeViolet: plain('#4a3f55', 0.95),
    spongeMouth: plain('#0b0c0b', 1),
    anemoneFoot: plain('#54302c', 0.6),
    /** Whatever is black and hard down there: urchins, and mussels shut tight. */
    urchin: plain('#101114', 0.42),
    /** A fish that has stopped. */
    fishSkin: { ...plain('#5b666b', 0.35, 0.3), sway: 0.3, thin: true },
    /** Water so full of salt that it lies in a lake of its own at the bottom of the sea, and nothing in it rots. */
    brine: plain('#04090a', 0.15),
    /** What stands in the tide, wood or concrete, stained by it and furred with weed and shell. */
    tideFur: {
        ...plain('#857d66', 0.8),
        patches: { cover: 0.35, meters: 0.45, amount: 0.8, color: '#4f5a38', roughness: -0.2 },
    },
    /** Bone, long scoured. */
    seaBone: plain('#b8b4a2', 0.85),
    abyssSilt,
    /** The rock the mud slides off down there, black and sharp. */
    abyssRock: {
        kind: 'standard',
        ...laidAt([4.6, 4.6], (meters) =>
            cragRockTexture({ seed: 12223, color: hex('#54565a'), stain: hex('#17191c'), wetness: 0.4, meters }),
        ),
        patches: { cover: 0.24, meters: 1.7, amount: 0.5, color: '#8b887d' },
        footstep: 'concrete',
    },
    /** The crust of a chimney hot water comes up through: soot black, with sulphur and rust bled down it. */
    smokerCrust: {
        kind: 'standard',
        ...laidAt([1.7, 1.7], (meters) =>
            cragRockTexture({ seed: 12224, color: hex('#4a3f38'), stain: hex('#8a5a22'), wetness: 0.2, meters }),
        ),
        patches: { cover: 0.3, meters: 0.6, amount: 0.7, color: '#a08a4a' },
        footstep: 'concrete',
    },
    /** The flesh of what lives without light, as pale as a root. */
    paleFlesh: { ...plain('#a99a92', 0.45), sway: 0.25 },
    /** What has grown up through the locks on the bed: as black as tar, and always wet. */
    blackGrowth: plain('#050709', 0.14),
    /** The lure of something that lives without light. */
    abyssGlow: glow('#1f9dff', 0.85),
    /** The tips of what grows on the bed there, each kind in a colour of its own. */
    abyssGlowGreen: glow('#14e07a', 0.6),
    abyssGlowViolet: glow('#6a35ff', 1),
    abyssGlowRed: glow('#ff2a10', 0.75),
} as const satisfies Record<string, MaterialSpec>;
