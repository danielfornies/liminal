import { type MaterialSpec, recipe } from '../materialSpec';
import { crazyPavingTexture } from '../textures/estateTextures';
import { ironRingTexture } from '../textures/metroTextures';
import { grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    metroIron: recipe(() => ironRingTexture({ seed: 12301, color: hex('#5a554b'), rust: hex('#5c3f2a'), rusted: 0.3 })),
    metroIronRust: recipe(() =>
        ironRingTexture({ seed: 12302, color: hex('#3d3a34'), rust: hex('#6a3d22'), rusted: 0.85 }),
    ),
    metroTile: tiles({
        seed: 12303,
        size: 512,
        columns: 5,
        rows: 10,
        staggered: true,
        swatches: swatches(['#d9cfae', 6], ['#d2c6a2', 4], ['#e0d7ba', 2], ['#c4b68f', 1]),
        groutWidth: 0.05,
        bevelWidth: 0.06,
        grout: grout('#6b6350', 0.85),
        roughnessRange: [0.08, 0.3],
        grime: 0.15,
    }),
    metroTileRed: tiles({
        seed: 12304,
        size: 512,
        columns: 5,
        rows: 10,
        staggered: true,
        swatches: swatches(['#5e1f1c', 5], ['#521a19', 4], ['#6b2621', 2], ['#431615', 1]),
        groutWidth: 0.05,
        bevelWidth: 0.06,
        grout: grout('#2b1c18', 0.85),
        roughnessRange: [0.06, 0.25],
        grime: 0.15,
    }),
    metroTileGreen: tiles({
        seed: 12305,
        size: 512,
        columns: 5,
        rows: 10,
        staggered: true,
        swatches: swatches(['#23463a', 5], ['#1d3c32', 4], ['#2c5345', 2], ['#183229', 1]),
        groutWidth: 0.05,
        bevelWidth: 0.06,
        grout: grout('#1a2420', 0.85),
        roughnessRange: [0.06, 0.25],
        grime: 0.15,
    }),
    metroTileBlack: tiles({
        seed: 12306,
        size: 1024,
        columns: 10,
        rows: 20,
        staggered: true,
        swatches: swatches(['#7d7663', 6], ['#756e5c', 5], ['#87806b', 3], ['#6a6453', 1]),
        groutWidth: 0.06,
        bevelWidth: 0.07,
        grout: grout('#1b1914', 0.9),
        roughnessRange: [0.2, 0.6],
        grime: 0.3,
    }),
    metroPaving: tiles({
        seed: 12307,
        size: 512,
        columns: 4,
        rows: 4,
        swatches: swatches(['#6c6962', 5], ['#64615b', 4], ['#74716a', 2]),
        groutWidth: 0.018,
        bevelWidth: 0.012,
        grout: grout('#34322e', 0.9),
        roughnessRange: [0.45, 0.75],
        grime: 0.75,
    }),
    metroTileWhite: tiles({
        seed: 12308,
        size: 512,
        columns: 3,
        rows: 6,
        swatches: swatches(['#ddd9cc', 6], ['#d6d1c2', 4], ['#e4e0d4', 2]),
        groutWidth: 0.03,
        bevelWidth: 0.03,
        grout: grout('#8f8a7c', 0.85),
        roughnessRange: [0.1, 0.32],
        grime: 0.35,
    }),
    metroShards: recipe(() =>
        crazyPavingTexture({
            seed: 12309,
            color: hex('#b9b2a2'),
            stones: [
                ...Array.from({ length: 8 }, () => hex('#e6e1d3')),
                ...Array.from({ length: 5 }, () => hex('#d9d2c1')),
                ...['#c8892b', '#d9a63c', '#2f5f8f', '#3d7f8c', '#a8432f'].map((each) => hex(each)),
            ],
            cells: 9,
            glazed: true,
        }),
    ),
};

/** Where hands and shoulders and years of brake dust have been over a tiled wall. */
const grubby = { cover: 0.1, meters: 1.4, amount: 0.28, color: '#2a241b', roughness: 0.15 } as const;

/** The metro: cast iron rings, glazed tile that was meant to be cheerful, and paving worn by everyone who is not there. */
export const metroMaterials = {
    /** The lining of a running tunnel, its rings going round it. One repeat is two rings along and a panel round. */
    metroIron: { kind: 'standard', textures: textures.metroIron, repeatMeters: [1.1, 1.1], normalScale: 1.3 },
    metroIronRust: { kind: 'standard', textures: textures.metroIronRust, repeatMeters: [1.1, 1.1], normalScale: 1.3 },
    metroTile: {
        kind: 'standard',
        textures: textures.metroTile,
        repeatMeters: [0.76, 0.76],
        normalScale: 0.7,
        patches: grubby,
    },
    metroTileRed: {
        kind: 'standard',
        textures: textures.metroTileRed,
        repeatMeters: [0.76, 0.76],
        normalScale: 0.7,
        patches: grubby,
    },
    metroTileGreen: {
        kind: 'standard',
        textures: textures.metroTileGreen,
        repeatMeters: [0.76, 0.76],
        normalScale: 0.7,
        patches: grubby,
    },
    /** The cream tile of a station nobody has washed since it was shut. */
    metroTileBlack: {
        kind: 'standard',
        textures: textures.metroTileBlack,
        repeatMeters: [1.52, 1.52],
        normalScale: 0.9,
        patches: { cover: 0.34, meters: 1.9, amount: 0.62, color: '#1a1712', roughness: 0.25 },
    },
    /** The plain white tile of the stations by the sea, laid straight. */
    metroTileWhite: {
        kind: 'standard',
        textures: textures.metroTileWhite,
        repeatMeters: [0.9, 0.9],
        normalScale: 0.6,
    },
    /** Tile broken on purpose and put together again as nothing in particular: white mostly, with ochre, sea blue and brick red. */
    metroShards: { kind: 'standard', textures: textures.metroShards, repeatMeters: [0.8, 0.8], normalScale: 0.9 },
    metroPaving: {
        kind: 'standard',
        textures: textures.metroPaving,
        repeatMeters: [2.4, 2.4],
        patches: { cover: 0.08, meters: 1.1, amount: 0.3 },
        reflection: { intensity: 0.35 },
        footstep: 'concrete',
    },
    /** The head of a rail, kept bright by trains that must still come. */
    railBright: plain('#9a958b', 0.28, 0.9),
    /** What a tunnel nobody can follow goes on into. */
    tunnelDark: { ...plain('#010101', 1), reflection: { intensity: 0 } },
    /** The white line along the edge of a platform. */
    platformEdge: { ...plain('#cfcabb', 0.6), footstep: 'concrete' },
} as const satisfies Record<string, MaterialSpec>;
