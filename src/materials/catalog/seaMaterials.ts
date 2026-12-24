import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import type { PhotoName } from '../textures/photoCatalog';
import { cragRockTexture } from '../textures/rockTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { fringe, glow, hex, laidAt, plain } from './helpers';

/** A shore's ground, painted again for the ragged fringe it lays over the ground beside it. */
const shoreGround = (seed: number, color: `#${string}`, ground: PhotoName, meters: Vec2, contrast = 0.8) => {
    const surface = () => photoGroundTexture({ seed, color: hex(color), meters, ground, contrast });
    return { surface, textures: recipe(surface), meters };
};

const beach = shoreGround(12201, '#b9ae97', 'sand', [3.2, 3.2]);
const black = shoreGround(12202, '#34322f', 'sand', [2.8, 2.8], 1.1);
const shingle = shoreGround(12203, '#6d6c69', 'gravel', [2.4, 2.4], 1.15);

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
    footstep: 'sand',
} satisfies StandardSpec;

/** The coast: its beaches, what the sea has eaten at, and what lies under it. */
export const seaMaterials = {
    beachSand,
    beachSandFringe: fringe(beachSand, beach.surface, 12211),
    blackSand,
    blackSandFringe: fringe(blackSand, black.surface, 12212),
    seaShingle,
    seaShingleFringe: fringe(seaShingle, shingle.surface, 12213),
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
    kelp: { ...plain('#3a4420', 0.6), sway: 0.5 },
    kelpDark: { ...plain('#232c1a', 0.6), sway: 0.5 },
    /** Bone, long scoured. */
    seaBone: plain('#b8b4a2', 0.85),
    /** The lure of something that lives without light. */
    abyssGlow: glow('#7fe0ff', 5),
} as const satisfies Record<string, MaterialSpec>;
