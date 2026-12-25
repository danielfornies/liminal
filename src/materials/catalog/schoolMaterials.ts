import { type MaterialSpec, recipe } from '../materialSpec';
import { terrazzoTexture } from '../textures/bathTextures';
import { linoleumTexture, paintedBlockTexture } from '../textures/officeTextures';
import { honoursBoardTexture } from '../textures/schoolTextures';
import { carpetTexture, plasterTexture } from '../textures/surfaceTextures';
import { grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    vinylTiles: tiles({
        seed: 12001,
        size: 512,
        columns: 4,
        rows: 4,
        swatches: swatches(['#d8d0b8', 6], ['#cfc6ac', 4], ['#e0d9c4', 3]),
        groutWidth: 0.01,
        bevelWidth: 0.005,
        grout: grout('#9a9280', 0.7),
        roughnessRange: [0.3, 0.5],
        brightnessJitter: 0.05,
        grime: 0.5,
    }),
    vinylPrimary: tiles({
        seed: 12002,
        size: 512,
        columns: 4,
        rows: 4,
        swatches: swatches(['#ddd5bd', 10], ['#b8463a', 1], ['#3d64a0', 1], ['#d8b03a', 1]),
        groutWidth: 0.01,
        bevelWidth: 0.005,
        grout: grout('#9a9280', 0.7),
        roughnessRange: [0.3, 0.5],
        brightnessJitter: 0.04,
        grime: 0.4,
    }),
    blockCream: recipe(() => paintedBlockTexture(12003, hex('#e4d9b2'))),
    blockSky: recipe(() => paintedBlockTexture(12004, hex('#b9cfd8'))),
    dadoTile: tiles({
        seed: 12005,
        size: 512,
        columns: 6,
        rows: 6,
        swatches: swatches(['#6f9a84', 5], ['#77a28b', 3], ['#64907a', 2]),
        groutWidth: 0.05,
        bevelWidth: 0.03,
        grout: grout('#c8c4b4', 0.85),
        roughnessRange: [0.08, 0.25],
        grime: 0.5,
    }),
    dadoTileOchre: tiles({
        seed: 12006,
        size: 512,
        columns: 6,
        rows: 6,
        swatches: swatches(['#c49a4a', 5], ['#b98e40', 3], ['#cfa656', 2]),
        groutWidth: 0.05,
        bevelWidth: 0.03,
        grout: grout('#cfc8b4', 0.85),
        roughnessRange: [0.08, 0.25],
        grime: 0.5,
    }),
    distemper: recipe(() => plasterTexture({ seed: 12007, color: hex('#e8e2cc') })),
    plasterWhite: recipe(() => plasterTexture({ seed: 12020, color: hex('#f1eee6') })),
    carpetPurple: recipe(() => carpetTexture({ seed: 12021, color: hex('#6a4c84') })),
    carpetGrey: recipe(() => carpetTexture({ seed: 12022, color: hex('#7d8088') })),
    linoOrange: recipe(() => linoleumTexture(12023, hex('#d9833c'), hex('#e6a05e'))),
    honoursBoard: recipe(() => honoursBoardTexture(12024)),
    terrazzo: recipe(() =>
        terrazzoTexture({
            seed: 12008,
            base: hex('#b8b2a4'),
            chips: [hex('#5e5a54'), hex('#e8e2d6'), hex('#8a6a52')],
            density: 44,
        }),
    ),
};

/** A school's lino and painted block, the glazed tile of its corridors and the terrazzo of a university's halls. */
export const schoolMaterials = {
    /** Vinyl tiles a foot square in cream and putty, worn grey along the ways most walked. */
    schoolVinyl: { kind: 'standard', textures: textures.vinylTiles, repeatMeters: [1.2, 1.2], footstep: 'tile' },
    /** The same tiles in a primary school, a red, a blue or a yellow one laid in now and then. */
    schoolVinylPrimary: {
        kind: 'standard',
        textures: textures.vinylPrimary,
        repeatMeters: [1.2, 1.2],
        footstep: 'tile',
    },
    /** Breeze block painted over and over in gloss cream, and a pale sky blue in the infants' wing. */
    schoolBlockCream: { kind: 'standard', textures: textures.blockCream, repeatMeters: [1.6, 1.6] },
    schoolBlockSky: { kind: 'standard', textures: textures.blockSky, repeatMeters: [1.6, 1.6] },
    /** Glazed tiles to shoulder height along a corridor, in a hospital green or a mustard. */
    schoolDadoGreen: { kind: 'standard', textures: textures.dadoTile, repeatMeters: [0.9, 0.9] },
    schoolDadoOchre: { kind: 'standard', textures: textures.dadoTileOchre, repeatMeters: [0.9, 0.9] },
    /** Plaster under distemper gone the colour of weak tea, over an old school's panelling. */
    schoolDistemper: {
        kind: 'standard',
        textures: textures.distemper,
        patches: { cover: 0.07, meters: 0.8, amount: 0.42 },
        repeatMeters: [2.2, 2.2],
    },
    /** Grey terrazzo flecked with black, white and brick: the floor of a university's halls. */
    schoolTerrazzo: {
        kind: 'standard',
        textures: textures.terrazzo,
        patches: { cover: 0.09, meters: 0.8, amount: 0.13, roughness: 0.3 },
        repeatMeters: [2.4, 2.4],
        footstep: 'tile',
        reflection: { intensity: 0.3 },
        wear: 0.7,
    },
    /** A new primary school's smooth white plaster over a dado of one bright paint, its floor a purple or grey carpet or orange lino. */
    schoolPlasterWhite: { kind: 'standard', textures: textures.plasterWhite, repeatMeters: [2.2, 2.2] },
    schoolDadoOrange: plain('#e0742c', 0.55),
    schoolDadoBlue: plain('#2f78c4', 0.55),
    schoolDadoYellow: plain('#f0b92a', 0.55),
    schoolCarpetPurple: {
        kind: 'standard',
        textures: textures.carpetPurple,
        repeatMeters: [1.5, 1.5],
        footstep: 'carpet',
    },
    /** The flame of a gas burner with its collar open. */
    gasFlame: { kind: 'emissive', color: '#2a6bff', luminance: 5 },
    schoolCarpetGrey: { kind: 'standard', textures: textures.carpetGrey, repeatMeters: [1.5, 1.5], footstep: 'carpet' },
    schoolLinoOrange: { kind: 'standard', textures: textures.linoOrange, repeatMeters: [1.5, 1.5], footstep: 'tile' },
    /** Green chalkboard, and the white of a classroom's ceiling. */
    schoolChalkboard: plain('#2c3f33', 0.85),
    /** One honours board to a repeat, its names in gilt. */
    honoursBoard: { kind: 'standard', textures: textures.honoursBoard, repeatMeters: [2.4, 1.6] },
    schoolCeiling: plain('#e6e3da', 0.9),
    /** The thick blue vinyl of a gym mat. */
    schoolGymMat: plain('#2f4f8a', 0.6),
} as const satisfies Record<string, MaterialSpec>;
