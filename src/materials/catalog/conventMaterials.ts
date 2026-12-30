import { type MaterialSpec, recipe } from '../materialSpec';
import { keyBorderTexture, lemonTableTexture, sisalTexture, thrownPlasterTexture } from '../textures/conventTextures';
import { aggregateTexture } from '../textures/grandTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { hex, plain, swatches, tiles } from './helpers';

const textures = {
    conventWhite: recipe(() => plasterTexture({ seed: 13001, color: hex('#ece7da') })),
    conventPlaster: recipe(() => plasterTexture({ seed: 13002, color: hex('#dccdac') })),
    conventOchre: recipe(() => plasterTexture({ seed: 13003, color: hex('#dcb878') })),
    conventStone: recipe(() => plasterTexture({ seed: 13004, color: hex('#d8cbad') })),
    conventPaving: recipe(() =>
        aggregateTexture({
            seed: 13005,
            matrix: hex('#b7a88a'),
            stones: [hex('#cdbf9f'), hex('#a3947a'), hex('#d8cdb2')],
        }),
    ),
    conventCotto: tiles({
        seed: 13006,
        size: 512,
        columns: 4,
        rows: 4,
        staggered: false,
        swatches: swatches(['#8a5238', 5], ['#7d4a34', 4], ['#96603f', 3], ['#70422f', 2]),
        groutWidth: 0.02,
        bevelWidth: 0.03,
        grout: { color: hex('#5b4636'), roughness: 0.9 },
        roughnessRange: [0.35, 0.6],
        grime: 0.2,
    }),
    conventLime: recipe(() => thrownPlasterTexture({ seed: 13009, color: hex('#e2d3b8') })),
    conventSisal: recipe(() => sisalTexture({ seed: 13010, color: hex('#94754c') })),
    conventWaxed: tiles({
        seed: 13011,
        size: 512,
        columns: 2,
        rows: 8,
        staggered: true,
        swatches: swatches(['#3d261d', 5], ['#35211a', 4], ['#452c21', 3], ['#2e1c16', 1]),
        groutWidth: 0.012,
        bevelWidth: 0.02,
        grout: { color: hex('#1e1410'), roughness: 0.8 },
        roughnessRange: [0.12, 0.26],
        grime: 0.1,
    }),
    keyBorder: recipe(() =>
        keyBorderTexture({ seed: 13007, dark: hex('#23232b'), pale: hex('#ddd3bb'), ochre: hex('#b0713a') }),
    ),
    lemonTable: recipe(() =>
        lemonTableTexture({
            seed: 13008,
            blue: hex('#3a5fa0'),
            leaf: hex('#4d7a45'),
            lemon: hex('#e4bf3d'),
            rose: hex('#b8655c'),
            cream: hex('#ece3cc'),
        }),
    ),
};

/** The convent on the cliff: lime and plaster that eight winters in ten have run down, brown tile, and what is painted on it. */
export const conventMaterials = {
    /** The white of its columns and its church. */
    conventWhite: {
        kind: 'standard',
        textures: textures.conventWhite,
        patches: { cover: 0.1, meters: 0.9, amount: 0.16, color: '#a8987a' },
        repeatMeters: [2, 2],
        normalScale: 1.5,
    },
    conventPlaster: {
        kind: 'standard',
        textures: textures.conventPlaster,
        patches: { cover: 0.2, meters: 1.4, amount: 0.3, color: '#8d7c5e' },
        repeatMeters: [2.5, 2.5],
        normalScale: 1.3,
    },
    conventOchre: {
        kind: 'standard',
        textures: textures.conventOchre,
        patches: { cover: 0.1, meters: 1.6, amount: 0.2, color: '#8a6f45' },
        repeatMeters: [2.5, 2.5],
    },
    /** What stands out in the rain: the cloister's arches and the ruin, with the black the wet has left down them. */
    conventStone: {
        kind: 'standard',
        textures: textures.conventStone,
        patches: { cover: 0.3, meters: 1.7, amount: 0.24, color: '#6a5f4c' },
        repeatMeters: [2, 2],
        normalScale: 1.7,
    },
    /** Warm distemper on the walls indoors, the colour of the end of the day. */
    conventLimewash: { ...plain('#d9c7a6', 0.85), patches: { cover: 0.08, meters: 1.5, amount: 0.1 } },
    conventPaving: {
        kind: 'standard',
        textures: textures.conventPaving,
        patches: { cover: 0.12, meters: 1.2, amount: 0.22, color: '#8a6a44' },
        repeatMeters: [1.6, 1.6],
        footstep: 'concrete',
    },
    conventCotto: {
        kind: 'standard',
        textures: textures.conventCotto,
        patches: { cover: 0.2, meters: 1.3, amount: 0.25, roughness: -0.15 },
        repeatMeters: [1.12, 1.12],
        reflection: { intensity: 0.18 },
        footstep: 'tile',
    },
    /** The vaults of the friars' corridors, thrown on by hand. */
    conventLime: { kind: 'standard', textures: textures.conventLime, repeatMeters: [1.5, 1.5], normalScale: 1.6 },
    /** Long tiles waxed for three hundred years, nearly black, with the lamps lying in them. */
    conventWaxed: {
        kind: 'standard',
        textures: textures.conventWaxed,
        repeatMeters: [1.2, 1.2],
        reflection: { intensity: 0.4 },
        footstep: 'tile',
    },
    conventSisal: { kind: 'standard', textures: textures.conventSisal, repeatMeters: [0.5, 0.5], footstep: 'carpet' },
    sisalHem: plain('#5e4229', 0.95),
    /** What the friars painted their benches and their doors. */
    benchBlack: plain('#191b21', 0.5),
    corduroyRed: plain('#7d1226', 0.95),
    corduroyGreen: plain('#1f3329', 0.95),
    keyBorder: { kind: 'standard', textures: textures.keyBorder, repeatMeters: [0.96, 0.44], footstep: 'tile' },
    lemonTable: { kind: 'standard', textures: textures.lemonTable, repeatMeters: [1, 1] },
    /** Rope the colour of sand, plaited round a chair, and the linen on the cushions. */
    chairRope: plain('#cfc3aa', 0.9),
    terraceLinen: plain('#e2d9c6', 0.95),
    /** Grey paint on a railing, gone to chalk. */
    terraceIron: plain('#77736c', 0.6, 0.35),
    /** Chestnut poles left out in the sun: rails, props and the logs over the colonnades. */
    chestnutPole: plain('#8d7456', 0.92),
    /** A split cane of the roofs, gone the colour of straw. */
    splitCane: plain('#b89b6b', 0.85),
} as const satisfies Record<string, MaterialSpec>;
