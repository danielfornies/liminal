import { type MaterialSpec, recipe } from '../materialSpec';
import { damaskTexture, patternCarpetTexture, plankTexture } from '../textures/patternTextures';
import { boardFormedConcreteTexture, marbleTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

const textures = {
    hotelCarpet: recipe(() =>
        patternCarpetTexture({ seed: 61, ground: hex('#5a1f22'), inks: [hex('#c19a4b'), hex('#2a3a4a')] }),
    ),
    damask: recipe(() => damaskTexture({ seed: 62, ground: hex('#6f6a4a'), ink: hex('#8f8556') })),
    woodPanel: recipe(() => plankTexture({ seed: 63, color: hex('#5a3520'), boards: 3, gap: 0.03, contrast: 0.15 })),
    hotelCeiling: recipe(() => plasterTexture({ seed: 64, color: hex('#e8dfc8'), stain: 0.12 })),
    marbleChecker: recipe(() =>
        marbleTexture({ seed: 65, base: hex('#ece6dc'), vein: hex('#8d8478'), alternate: hex('#2a2626'), slabs: 2 }),
    ),
    marbleWhite: recipe(() => marbleTexture({ seed: 66, base: hex('#f1ece4'), vein: hex('#a39a8f') })),
    palaceWall: recipe(() => plasterTexture({ seed: 67, color: hex('#e9c9bd'), stain: 0.05 })),
    boardConcrete: recipe(() => boardFormedConcreteTexture({ seed: 68, color: hex('#9a978f') })),
    polishedConcrete: recipe(() => plasterTexture({ seed: 69, color: hex('#8c8a85'), stain: 0.25 })),
};

/** The hotel, the palace and the brutalist halls. */
export const grandMaterials = {
    hotelCarpet: { kind: 'standard', textures: textures.hotelCarpet, repeatMeters: [2, 2] },
    damask: { kind: 'standard', textures: textures.damask, repeatMeters: [1.2, 1.6] },
    woodPanel: { kind: 'standard', textures: textures.woodPanel, repeatMeters: [1.8, 1] },
    hotelCeiling: { kind: 'standard', textures: textures.hotelCeiling, repeatMeters: [3, 3] },
    marbleChecker: {
        kind: 'standard',
        textures: textures.marbleChecker,
        repeatMeters: [2.4, 2.4],
        reflection: { intensity: 1 },
        normalScale: 0.3,
    },
    marbleWhite: { kind: 'standard', textures: textures.marbleWhite, repeatMeters: [2, 2], normalScale: 0.3 },
    palaceWall: { kind: 'standard', textures: textures.palaceWall, repeatMeters: [3, 3] },
    palaceCeiling: { kind: 'standard', textures: textures.hotelCeiling, repeatMeters: [4, 4], color: '#fff6e6' },
    velvet: plain('#5e0f1a', 0.9),
    boardConcrete: { kind: 'standard', textures: textures.boardConcrete, repeatMeters: [3, 1.8], normalScale: 1.2 },
    polishedConcrete: {
        kind: 'standard',
        textures: textures.polishedConcrete,
        repeatMeters: [4, 4],
        reflection: { intensity: 0.6 },
        roughness: 0.6,
    },
} as const satisfies Record<string, MaterialSpec>;
