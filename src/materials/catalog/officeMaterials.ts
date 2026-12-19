import { type MaterialSpec, recipe } from '../materialSpec';
import {
    carpetTilesTexture,
    corkTexture,
    fabricPanelTexture,
    linoleumTexture,
    paintedBlockTexture,
    parquetTexture,
    slatCeilingTexture,
    whiteboardTexture,
    woodPanellingTexture,
} from '../textures/officeTextures';
import { ceilingTileTexture } from '../textures/panelTextures';
import {
    carpetTexture,
    fabricTexture,
    plasterTexture,
    wallpaperTexture,
    woodTexture,
} from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

const textures = {
    carpet: recipe(() => carpetTexture({ seed: 24, color: hex('#7b7a62') })),
    wallpaper: recipe(() => wallpaperTexture({ seed: 25, color: hex('#cbbd84') })),
    ceilingTiles: recipe(() => ceilingTileTexture(26)),
    lino: recipe(() => linoleumTexture(7001, hex('#8f9a86'), hex('#c8cdb8'))),
    linoBlue: recipe(() => linoleumTexture(7002, hex('#6f8491'), hex('#b9c7cc'))),
    carpetTiles: recipe(() => carpetTilesTexture(7003, hex('#6d7279'), hex('#7d6f66'))),
    carpetTilesRust: recipe(() => carpetTilesTexture(7004, hex('#8a5a44'), hex('#5f6a73'))),
    parquet: recipe(() => parquetTexture(7005, hex('#a8794a'))),
    blockGreen: recipe(() => paintedBlockTexture(7006, hex('#a6b69c'))),
    blockCream: recipe(() => paintedBlockTexture(7007, hex('#d6cdb0'))),
    fabricPanel: recipe(() => fabricPanelTexture(7008, hex('#8d96a0'))),
    fabricPanelRust: recipe(() => fabricPanelTexture(7009, hex('#a8715a'))),
    panelling: recipe(() => woodPanellingTexture(7010, hex('#9c6a3f'))),
    slats: recipe(() => slatCeilingTexture(7011, hex('#b88a5a'))),
    plasterCeiling: recipe(() => plasterTexture({ seed: 7012, color: hex('#e3dfd2'), stain: 0.16 })),
    cork: recipe(() => corkTexture(7013)),
    whiteboard: recipe(() => whiteboardTexture(7014)),
    chairTeal: recipe(() => fabricTexture({ seed: 7015, color: hex('#3f7a7c') })),
    chairMustard: recipe(() => fabricTexture({ seed: 7016, color: hex('#c19a3a') })),
    chairOrange: recipe(() => fabricTexture({ seed: 7017, color: hex('#c0622e') })),
    oak: recipe(() => woodTexture({ seed: 7018, color: hex('#c19a68'), contrast: 0.14 })),
    walnut: recipe(() => woodTexture({ seed: 7019, color: hex('#5e3f2a'), contrast: 0.2 })),
    greyCarpet: recipe(() => carpetTexture({ seed: 7020, color: hex('#5c5f63') })),
};

/** Carpet, wallpaper and suspended ceilings of the endless offices, and the other ways a floor of them is done out. */
export const officeMaterials = {
    carpet: { kind: 'standard', textures: textures.carpet, repeatMeters: [1.5, 1.5] },
    wallpaper: { kind: 'standard', textures: textures.wallpaper, repeatMeters: [1.1, 1.1] },
    ceilingTile: { kind: 'standard', textures: textures.ceilingTiles, repeatMeters: [1.2, 1.2] },
    baseboard: plain('#4a3b2c', 0.6),
    /** Sheet lino in two greens, seamed every half metre, and a blue one for the corridors. */
    officeLino: { kind: 'standard', textures: textures.lino, repeatMeters: [2, 2], footstep: 'tile' },
    officeLinoBlue: { kind: 'standard', textures: textures.linoBlue, repeatMeters: [2, 2], footstep: 'tile' },
    /** Carpet tiles, a few of another dye lot among them. */
    officeCarpetTiles: {
        kind: 'standard',
        textures: textures.carpetTiles,
        repeatMeters: [2.4, 2.4],
        footstep: 'carpet',
    },
    officeCarpetTilesRust: {
        kind: 'standard',
        textures: textures.carpetTilesRust,
        repeatMeters: [2.4, 2.4],
        footstep: 'carpet',
    },
    officeGreyCarpet: { kind: 'standard', textures: textures.greyCarpet, repeatMeters: [1.5, 1.5], footstep: 'carpet' },
    officeParquet: {
        kind: 'standard',
        textures: textures.parquet,
        repeatMeters: [2, 2],
        footstep: 'wood',
        clearcoat: { amount: 0.25, roughness: 0.5 },
    },
    officeBlockGreen: { kind: 'standard', textures: textures.blockGreen, repeatMeters: [1.6, 1.6] },
    officeBlockCream: { kind: 'standard', textures: textures.blockCream, repeatMeters: [1.6, 1.6] },
    officeFabricPanel: { kind: 'standard', textures: textures.fabricPanel, repeatMeters: [1.2, 1.2] },
    officeFabricPanelRust: { kind: 'standard', textures: textures.fabricPanelRust, repeatMeters: [1.2, 1.2] },
    officePanelling: { kind: 'standard', textures: textures.panelling, repeatMeters: [1.5, 2.4] },
    officeSlatCeiling: { kind: 'standard', textures: textures.slats, repeatMeters: [1.6, 1.6] },
    officePlasterCeiling: { kind: 'standard', textures: textures.plasterCeiling, repeatMeters: [3, 3] },
    officeSkirtGrey: plain('#55575a', 0.5),
    officeSkirtOak: plain('#6d4a2c', 0.45),
    /** What goes on the walls and about the floor of an office. */
    corkBoard: { kind: 'standard', textures: textures.cork, repeatMeters: [0.6, 0.6] },
    whiteboard: { kind: 'standard', textures: textures.whiteboard, repeatMeters: [1.2, 0.9] },
    chairTeal: { kind: 'standard', textures: textures.chairTeal, repeatMeters: [0.5, 0.5] },
    chairMustard: { kind: 'standard', textures: textures.chairMustard, repeatMeters: [0.5, 0.5] },
    chairOrange: { kind: 'standard', textures: textures.chairOrange, repeatMeters: [0.5, 0.5] },
    deskOak: { kind: 'standard', textures: textures.oak, repeatMeters: [1.2, 1.2] },
    deskWalnut: { kind: 'standard', textures: textures.walnut, repeatMeters: [1.2, 1.2] },
    plantPotWhite: plain('#d9d6cc', 0.5),
    serverBlack: plain('#1c1f22', 0.4, 0.5),
    vendingBlue: plain('#2b4a78', 0.35, 0.3),
    vendingRed: plain('#a82d2a', 0.35, 0.3),
    frostedGlass: { kind: 'glass', color: '#dfe8e8', opacity: 0.55 },
    ledGreen: { kind: 'emissive', color: '#5dff8a', luminance: 2.2 },
    ledAmber: { kind: 'emissive', color: '#ffb23a', luminance: 2.2 },
} as const satisfies Record<string, MaterialSpec>;
