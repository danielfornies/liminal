import { type MaterialSpec, recipe } from '../materialSpec';
import { plankTexture } from '../textures/patternTextures';
import { fabricTexture, plasterTexture } from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

const textures = {
    whiteWall: recipe(() => plasterTexture({ seed: 12101, color: hex('#f1efea'), stain: 0.03 })),
    greyWall: recipe(() => plasterTexture({ seed: 12102, color: hex('#b9b8b4'), stain: 0.05 })),
    oakBoards: recipe(() => plankTexture({ seed: 12103, color: hex('#c9a87c'), boards: 4, gap: 0.02, contrast: 0.14 })),
    darkBoards: recipe(() => plankTexture({ seed: 12104, color: hex('#5a3e2a'), boards: 4, gap: 0.02, contrast: 0.2 })),
    salonRed: recipe(() => fabricTexture({ seed: 12105, color: hex('#7c2228') })),
    salonGreen: recipe(() => fabricTexture({ seed: 12106, color: hex('#2f4a3e') })),
    resin: recipe(() => plasterTexture({ seed: 12107, color: hex('#d6d4cf'), stain: 0.06 })),
};

/**
 * The gallery's white walls and pale boards, the grey of a contemporary hall's resin floor, a museum's red
 * and green silk over dark boards, and the black of a room where a film plays.
 */
export const galleryMaterials = {
    /** Plaster painted white so often it has no texture left: the white cube. */
    galleryWhite: { kind: 'standard', textures: textures.whiteWall, repeatMeters: [3, 3], roughness: 0.92 },
    /** A warm mid grey, for a wall that sets off something pale. */
    galleryGrey: { kind: 'standard', textures: textures.greyWall, repeatMeters: [3, 3], roughness: 0.92 },
    /** Wide boards of pale oak, oiled, running the length of the room. */
    galleryOak: {
        kind: 'standard',
        textures: textures.oakBoards,
        repeatMeters: [3, 1.2],
        footstep: 'wood',
        reflection: { intensity: 0.25 },
    },
    /** Dark stained boards in an old museum's rooms. */
    galleryDarkOak: {
        kind: 'standard',
        textures: textures.darkBoards,
        repeatMeters: [3, 1.2],
        footstep: 'wood',
        reflection: { intensity: 0.35 },
    },
    /** A seamless floor of pale grey resin, polished so the room stands upside down in it. */
    galleryResin: {
        kind: 'standard',
        textures: textures.resin,
        repeatMeters: [5, 5],
        footstep: 'concrete',
        roughness: 0.3,
        reflection: { intensity: 0.7 },
    },
    /** Silk stretched over the walls of a picture gallery, in claret and in a deep bottle green. */
    gallerySalonRed: { kind: 'standard', textures: textures.salonRed, repeatMeters: [1.2, 1.2] },
    gallerySalonGreen: { kind: 'standard', textures: textures.salonGreen, repeatMeters: [1.2, 1.2] },
    /** The matt black of a room built to show a film. */
    galleryBlack: plain('#141414', 0.95),
    /** The white of a gallery's ceiling. */
    galleryCeiling: plain('#ecebe6', 0.95),
} as const satisfies Record<string, MaterialSpec>;
