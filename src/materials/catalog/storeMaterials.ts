import { type MaterialSpec, recipe } from '../materialSpec';
import { plasterTexture, woodTexture } from '../textures/surfaceTextures';
import { grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    showroomFloor: tiles({
        seed: 121,
        size: 512,
        columns: 2,
        swatches: swatches(['#b9b7b0', 4], ['#b2b0a9', 3], ['#c0beb7', 2]),
        groutWidth: 0.006,
        bevelWidth: 0.004,
        grout: grout('#8f8d87', 0.6),
        roughnessRange: [0.25, 0.4],
        brightnessJitter: 0.04,
        grime: 0.15,
    }),
    showroomWall: recipe(() => plasterTexture({ seed: 122, color: hex('#e8e6df'), stain: 0.03 })),
    birch: recipe(() => woodTexture({ seed: 123, color: hex('#d4b994'), contrast: 0.12 })),
};

/** A furniture showroom: pale vinyl floors, white partitions, birch veneer and the colours of its room sets. */
export const storeMaterials = {
    showroomFloor: {
        kind: 'standard',
        textures: textures.showroomFloor,
        repeatMeters: [1.2, 1.2],
        reflection: { intensity: 0.45 },
    },
    showroomWall: { kind: 'standard', textures: textures.showroomWall, repeatMeters: [3, 3] },
    birch: { kind: 'standard', textures: textures.birch, repeatMeters: [1.2, 1.2] },
    /** Room-set feature walls, each painted a colour no one would choose at home. */
    roomSetSage: plain('#8d9b84', 0.85),
    roomSetClay: plain('#b47d62', 0.85),
    roomSetNavy: plain('#2f3d55', 0.85),
    roomSetMustard: plain('#c39a3c', 0.85),
    sofaGrey: plain('#7c7d7d', 0.95),
    sofaOat: plain('#c8bba2', 0.95),
    /** The store's own signage colour, on aisle markers, tags and the floor's arrows. */
    signOrange: plain('#d9762b', 0.6),
} as const satisfies Record<string, MaterialSpec>;
