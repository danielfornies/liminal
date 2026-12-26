import type { Vec2 } from '../../types/geometry';
import type { MaterialSpec, StandardSpec } from '../materialSpec';
import { recipe } from '../materialSpec';
import { photoGroundTexture, wetMudTexture } from '../textures/groundTextures';
import { cragRockTexture } from '../textures/rockTextures';
import { grassTuftTexture } from '../textures/wildTextures';
import { fringe, hex, laidAt } from './helpers';

/** The mud of the swamps, painted again for the ragged fringe it lays over the ground beside it. */
const swampMudMeters: Vec2 = [3.9, 3.9];
const swampMudSurface = () => wetMudTexture({ seed: 9901, color: hex('#443d33'), meters: swampMudMeters, slurry: 0.4 });

const textures = {
    swampMud: recipe(swampMudSurface),
    driedMud: laidAt([2.6, 2.6], (meters) =>
        photoGroundTexture({ seed: 9902, color: hex('#6d6455'), meters, ground: 'mud', patch: 1.1, roughness: 0.9 }),
    ),
    mireBark: laidAt([0.9, 1.8], (meters) =>
        photoGroundTexture({
            seed: 9903,
            color: hex('#5d564c'),
            meters,
            ground: 'bark',
            turned: false,
            roughness: 0.82,
            contrast: 1.15,
        }),
    ),
    mireStone: laidAt([2.2, 2.2], (meters) =>
        cragRockTexture({ seed: 9904, color: hex('#a3a398'), stain: hex('#4a4538'), wetness: 0.4, meters }),
    ),
    reedTuft: recipe(() => grassTuftTexture({ seed: 9905, color: hex('#2f2a20'), tip: hex('#57503f'), size: 512 })),
};

const swampMud = {
    kind: 'standard',
    textures: textures.swampMud,
    repeatMeters: swampMudMeters,
    normalScale: 1.3,
    // Where the water has only just drawn off, it is darker. Any gloss would strew its bumps with sparks of light.
    patches: { cover: 0.4, meters: 2.4, amount: 0.35, color: '#1d1912' },
    footstep: 'mud',
} satisfies StandardSpec;

/** The swamps: mud, the water standing in it, and what has been in both too long. */
export const swampMaterials = {
    swampMud,
    swampMudFringe: fringe(swampMud, swampMudSurface, 9920),
    /** Mud that climbed something and dried on it. */
    driedMud: { kind: 'standard', ...textures.driedMud, normalScale: 1.2, footstep: 'mud' },
    /** Mud with so much water in it that it lies level: nothing under its surface shows. */
    mireWater: { kind: 'water', color: '#3a3529', clarity: -2.2, sky: '#38424a' },
    /** The bark of trees drowned standing, grey and wet through. */
    mireBark: { kind: 'standard', ...textures.mireBark, normalScale: 1.6 },
    /** Pale stone the mud has run down. */
    mireStone: {
        kind: 'standard',
        ...textures.mireStone,
        patches: { cover: 0.34, meters: 0.55, amount: 0.62, color: '#3a3328', roughness: -0.12 },
        footstep: 'concrete',
    },
    /** Reeds and sedge that died standing in the mud, brown and wet through. */
    reedTuft: {
        kind: 'standard',
        textures: textures.reedTuft,
        repeatMeters: [1, 1],
        cutout: true,
        sway: 0.1,
        castShadow: false,
    },
} as const satisfies Record<string, MaterialSpec>;
