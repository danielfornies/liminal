import { type MaterialSpec, recipe } from '../materialSpec';
import { carpetTexture, plasterTexture } from '../textures/surfaceTextures';
import { grout, hex, laidAt, plain, swatches, tiles } from './helpers';

const textures = {
    tile: tiles({
        seed: 18201,
        size: 512,
        columns: 4,
        swatches: swatches(['#cfc6b4', 5], ['#c9bfac', 4], ['#d4ccbc', 3]),
        groutWidth: 0.018,
        bevelWidth: 0.008,
        grout: grout('#8d8474'),
        roughnessRange: [0.16, 0.34],
        brightnessJitter: 0.05,
        grime: 0.22,
    }),
    tileRose: tiles({
        seed: 18202,
        size: 512,
        columns: 4,
        swatches: swatches(['#d3bdb2', 5], ['#cdb5aa', 4], ['#d9c6bc', 3]),
        groutWidth: 0.018,
        bevelWidth: 0.008,
        grout: grout('#93827a'),
        roughnessRange: [0.16, 0.34],
        brightnessJitter: 0.05,
        grime: 0.22,
    }),
    quarry: tiles({
        seed: 18203,
        size: 512,
        columns: 6,
        swatches: swatches(['#7d4a35', 5], ['#744330', 4], ['#87533c', 3]),
        groutWidth: 0.05,
        bevelWidth: 0.012,
        grout: grout('#4a3a30'),
        roughnessRange: [0.28, 0.5],
        brightnessJitter: 0.07,
        grime: 0.3,
    }),
    band: tiles({
        seed: 18204,
        size: 256,
        columns: 4,
        swatches: swatches(['#a8654c', 4], ['#a15e46', 3]),
        groutWidth: 0.03,
        grout: grout('#6b4a3d'),
        roughnessRange: [0.2, 0.4],
        brightnessJitter: 0.05,
        grime: 0.25,
    }),
    skylight: recipe(() => plasterTexture({ seed: 18206, color: hex('#dfe4e4') })),
    carpet: laidAt([1.6, 1.6], (meters) => carpetTexture({ seed: 18207, color: hex('#6b6169'), meters })),
    carpetWorn: laidAt([1.6, 1.6], (meters) => carpetTexture({ seed: 18208, color: hex('#7f766f'), meters })),
    carpetFresh: laidAt([1.6, 1.6], (meters) => carpetTexture({ seed: 18207, color: hex('#534857'), meters })),
    bandGreen: tiles({
        seed: 18205,
        size: 256,
        columns: 4,
        swatches: swatches(['#5f8a82', 4], ['#58827b', 3]),
        groutWidth: 0.03,
        grout: grout('#3f5551'),
        roughnessRange: [0.2, 0.4],
        brightnessJitter: 0.05,
        grime: 0.25,
    }),
};

const laid = { kind: 'standard', footstep: 'tile', reflection: { intensity: 0.5 } } as const;

/** A shopping mall: what its floors are tiled in, and what its shops and its galleries are painted. */
export const mallMaterials = {
    mallTile: {
        ...laid,
        textures: textures.tile,
        repeatMeters: [1.2, 1.2],
        patches: { cover: 0.08, meters: 0.9, amount: 0.16, roughness: 0.3 },
    },
    mallTileRose: {
        ...laid,
        textures: textures.tileRose,
        repeatMeters: [1.2, 1.2],
        patches: { cover: 0.08, meters: 0.9, amount: 0.16, roughness: 0.3 },
    },
    mallQuarry: {
        ...laid,
        textures: textures.quarry,
        repeatMeters: [1.2, 1.2],
        reflection: { intensity: 0.3 },
        patches: { cover: 0.08, meters: 0.9, amount: 0.2, roughness: 0.3 },
    },
    /** The bands let into the floors, and what the planters and the fountain are clad in. */
    mallBand: { ...laid, textures: textures.band, repeatMeters: [0.6, 0.6] },
    mallBandGreen: { ...laid, textures: textures.bandGreen, repeatMeters: [0.6, 0.6] },
    /** The glass in the roof, with years of weather on it: a grey day, and what has blown up there. */
    mallSkylight: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 1.7,
        textures: textures.skylight,
        repeatMeters: [6, 9],
        daylight: true,
    },
    mallTeak: plain('#6e4a30', 0.5),
    mallPeach: plain('#cf9a80', 0.7),
    mallSeaGreen: plain('#7ba39a', 0.7),
    mallMauve: plain('#9a8299', 0.7),
    mallMustard: plain('#b98a3e', 0.7),
    /** Where a name was on a fascia for years, and the paint under it never saw the day. */
    mallGhost: plain('#d8d0c0', 0.8),
    /** The bottom of a fountain with the water gone: a tide line of lime on blue. */
    mallBasin: plain('#5f8fa0', 0.55),
    /** Carpet with the racks gone from it. */
    mallCarpet: { kind: 'standard', ...textures.carpet, footstep: 'carpet' },
    mallCarpetWorn: { kind: 'standard', ...textures.carpetWorn, footstep: 'carpet' },
    /** The same where something stood on it, and nobody walked. */
    mallCarpetFresh: { kind: 'standard', ...textures.carpetFresh, footstep: 'carpet' },
    mallCoin: plain('#b08d4c', 0.35, 0.9),
} as const satisfies Record<string, MaterialSpec>;
