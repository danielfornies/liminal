import { type MaterialSpec, recipe } from '../materialSpec';
import {
    corrugatedTexture,
    kitchenTileTexture,
    knottedCarpetTexture,
    paintedBrickTexture,
    terrazzoTexture,
} from '../textures/storeTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { plankTexture, woodTexture } from '../textures/woodTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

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
    showroomWall: recipe(() => plasterTexture({ seed: 122, color: hex('#e8e6df') })),
    birch: laidAt([1.2, 1.2], (meters) => woodTexture({ seed: 123, color: hex('#d4b994'), contrast: 0.12, meters })),
    terrazzo: recipe(() =>
        terrazzoTexture(7101, hex('#d6d2c6'), [hex('#7e8a82'), hex('#b4846a'), hex('#e9e5da'), hex('#505a62')]),
    ),
    terrazzoPink: recipe(() =>
        terrazzoTexture(7102, hex('#d8c3b8'), [hex('#a8625a'), hex('#efe4da'), hex('#6a7f72'), hex('#8a8a92')]),
    ),
    oakPlank: laidAt([1.6, 1.6], (meters) =>
        plankTexture({ seed: 7103, color: hex('#c9a574'), boards: 5, gap: 0.02, contrast: 0.18, length: 1.2, meters }),
    ),
    greyPlank: laidAt([1.6, 1.6], (meters) =>
        plankTexture({ seed: 7104, color: hex('#8f8c84'), boards: 6, gap: 0.02, contrast: 0.12, length: 1.2, meters }),
    ),
    whiteBrick: recipe(() => paintedBrickTexture(7105, hex('#ebe6da'))),
    sageTile: recipe(() => kitchenTileTexture(7106, hex('#9fb5a4'))),
    mustardTile: recipe(() => kitchenTileTexture(7107, hex('#d2a844'), 6)),
    ceilingBoard: recipe(() => plasterTexture({ seed: 7108, color: hex('#cfcdc6') })),
    carpetWine: recipe(() =>
        knottedCarpetTexture(7121, { field: hex('#6e1f1e'), figure: hex('#1f2b44'), line: hex('#cdb68a') }),
    ),
    carpetIndigo: recipe(() =>
        knottedCarpetTexture(7122, { field: hex('#1f2f4c'), figure: hex('#7a2a22'), line: hex('#c9b994') }),
    ),
    corrugated: recipe(() => corrugatedTexture(7112, hex('#a8acae'))),
    pine: laidAt([1.2, 1.2], (meters) => woodTexture({ seed: 7113, color: hex('#dcc08a'), contrast: 0.2, meters })),
    beech: laidAt([1.2, 1.2], (meters) => woodTexture({ seed: 7114, color: hex('#b98a5a'), contrast: 0.16, meters })),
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
    birch: { kind: 'standard', ...textures.birch },
    /** Room-set feature walls, each painted a colour no one would choose at home. */
    roomSetSage: plain('#8d9b84', 0.85),
    roomSetClay: plain('#b47d62', 0.85),
    roomSetNavy: plain('#2f3d55', 0.85),
    roomSetMustard: plain('#c39a3c', 0.85),
    sofaGrey: plain('#7c7d7d', 0.95),
    sofaOat: plain('#c8bba2', 0.95),
    /** The store's own signage colour, on aisle markers, tags and the floor's arrows. */
    signOrange: plain('#d9762b', 0.6),
    /** The store done out in terrazzo, in oak boards, in whitewashed brick, in kitchen tile. */
    storeTerrazzo: {
        kind: 'standard',
        textures: textures.terrazzo,
        patches: { cover: 0.09, meters: 0.7, amount: 0.13, roughness: 0.3 },
        repeatMeters: [2, 2],
        footstep: 'tile',
        reflection: { intensity: 0.5 },
    },
    storeTerrazzoPink: {
        kind: 'standard',
        textures: textures.terrazzoPink,
        patches: { cover: 0.09, meters: 0.7, amount: 0.13, roughness: 0.3 },
        repeatMeters: [2, 2],
        footstep: 'tile',
        reflection: { intensity: 0.4 },
    },
    storeOakFloor: { kind: 'standard', ...textures.oakPlank, footstep: 'wood' },
    storeGreyFloor: { kind: 'standard', ...textures.greyPlank, footstep: 'wood' },
    storeWhiteBrick: { kind: 'standard', textures: textures.whiteBrick, repeatMeters: [2, 2] },
    storeSageTile: { kind: 'standard', textures: textures.sageTile, repeatMeters: [1.2, 1.2] },
    storeMustardTile: { kind: 'standard', textures: textures.mustardTile, repeatMeters: [1.2, 1.2] },
    storeCeilingBoard: {
        kind: 'standard',
        textures: textures.ceilingBoard,
        patches: { cover: 0.07, meters: 0.9, amount: 0.17 },
        repeatMeters: [3, 3],
    },
    storeSkirtOak: plain('#8a6a45', 0.5),
    storeSkirtGrey: plain('#55575a', 0.5),
    carpetWine: { kind: 'standard', textures: textures.carpetWine, repeatMeters: [1, 1] },
    carpetIndigo: { kind: 'standard', textures: textures.carpetIndigo, repeatMeters: [1, 1] },
    storeCorrugated: { kind: 'standard', textures: textures.corrugated, repeatMeters: [1, 1], metalness: 0.4 },
    storePine: { kind: 'standard', ...textures.pine },
    storeBeech: { kind: 'standard', ...textures.beech },
    /** Lacquered fronts of the display kitchens and the toys of the children's department. */
    kitchenWhite: plain('#e9e8e2', 0.3),
    kitchenGreen: plain('#5d7a68', 0.35),
    kitchenBlack: plain('#26282b', 0.3),
    kitchenRed: plain('#a63a32', 0.35),
    toyGreen: plain('#58a65a', 0.5),
    toyPink: plain('#e48aa8', 0.5),
    lampShadeLinen: plain('#e8dcc0', 0.9),
    /** A paper lamp with its bulb on, dim enough that a hundred of them do not dazzle. */
    paperLamp: glow('#ffd9a6', 1.35),
    lampShadeRed: plain('#b04a3a', 0.85),
    lampShadeBlack: plain('#2a2a2c', 0.7),
    mattressTicking: plain('#d9dcdf', 0.95),
    mattressStripe: plain('#9fb3c9', 0.95),
    cutlery: plain('#c4c8cc', 0.25, 0.9),
} as const satisfies Record<string, MaterialSpec>;
