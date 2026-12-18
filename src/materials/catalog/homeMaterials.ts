import { type MaterialSpec, recipe } from '../materialSpec';
import { patternCarpetTexture, plankTexture } from '../textures/patternTextures';
import { plasterTexture, wallpaperTexture } from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

const textures = {
    floorboards: recipe(() => plankTexture({ seed: 101, color: hex('#8a6440'), boards: 6, gap: 0.025, contrast: 0.2 })),
    bedroomWallpaper: recipe(() => wallpaperTexture({ seed: 102, color: hex('#a7b29c') })),
    bedroomCeiling: recipe(() => plasterTexture({ seed: 103, color: hex('#ece7dc'), stain: 0.05 })),
    bedroomRug: recipe(() =>
        patternCarpetTexture({ seed: 104, ground: hex('#6e3d34'), inks: [hex('#d1b27a'), hex('#33485c')] }),
    ),
};

/** The bedroom every game starts in: worn floorboards, faded wallpaper, a rug and a quilt. */
export const homeMaterials = {
    floorboards: {
        kind: 'standard',
        textures: textures.floorboards,
        repeatMeters: [2.4, 0.9],
        reflection: { intensity: 0.25 },
    },
    bedroomWallpaper: { kind: 'standard', textures: textures.bedroomWallpaper, repeatMeters: [1.1, 1.1] },
    bedroomCeiling: { kind: 'standard', textures: textures.bedroomCeiling, repeatMeters: [3, 3] },
    bedroomRug: { kind: 'standard', textures: textures.bedroomRug, repeatMeters: [1.4, 1.4] },
    quilt: plain('#6f8197', 0.92),
} as const satisfies Record<string, MaterialSpec>;
