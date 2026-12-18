import { type MaterialSpec, recipe } from '../materialSpec';
import { ceilingTileTexture } from '../textures/panelTextures';
import { carpetTexture, wallpaperTexture } from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

const textures = {
    carpet: recipe(() => carpetTexture({ seed: 24, color: hex('#7b7a62') })),
    wallpaper: recipe(() => wallpaperTexture({ seed: 25, color: hex('#cbbd84') })),
    ceilingTiles: recipe(() => ceilingTileTexture(26)),
};

/** Carpet, wallpaper and suspended ceilings of the endless offices. */
export const officeMaterials = {
    carpet: { kind: 'standard', textures: textures.carpet, repeatMeters: [1.5, 1.5] },
    wallpaper: { kind: 'standard', textures: textures.wallpaper, repeatMeters: [1.1, 1.1] },
    ceilingTile: { kind: 'standard', textures: textures.ceilingTiles, repeatMeters: [1.2, 1.2] },
    baseboard: plain('#4a3b2c', 0.6),
} as const satisfies Record<string, MaterialSpec>;
