import { type MaterialSpec, recipe } from '../materialSpec';
import { boneStackTexture, loculiWallTexture } from '../textures/graveTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { caveRockTexture } from '../textures/rockTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { clippedHedgeTexture } from '../textures/wildTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

const textures = {
    catacombRock: laidAt([4, 3], (meters) =>
        caveRockTexture({
            seed: 9511,
            color: hex('#b3a583'),
            stain: hex('#76593a'),
            wetness: 0.25,
            pits: 0.08,
            meters,
        }),
    ),
    catacombLoculi: recipe(() => loculiWallTexture({ seed: 9512, color: hex('#ab9c7a') })),
    boneStack: recipe(() => boneStackTexture({ seed: 9513, color: hex('#d4c8a6') })),
    catacombFloor: laidAt([2.2, 2.2], (meters) =>
        photoGroundTexture({ seed: 9514, color: hex('#5c4f3f'), meters, ground: 'gravel' }),
    ),
    cryptStone: tiles({
        seed: 9515,
        size: 512,
        columns: 2,
        rows: 3,
        staggered: true,
        swatches: swatches(['#a69c84', 4], ['#988e78', 3], ['#b3a98f', 2], ['#847b68', 1]),
        groutWidth: 0.05,
        bevelWidth: 0.1,
        grout: grout('#2a241b', 0.95),
        roughnessRange: [0.75, 0.95],
        brightnessJitter: 0.14,
        grime: 0.7,
    }),
    cryptFlags: tiles({
        seed: 9516,
        size: 512,
        columns: 3,
        rows: 3,
        swatches: swatches(['#7a7060', 4], ['#6c6354', 3], ['#867c69', 2]),
        groutWidth: 0.07,
        bevelWidth: 0.08,
        grout: grout('#1d1710', 0.95),
        roughnessRange: [0.7, 0.92],
        brightnessJitter: 0.18,
        grime: 0.9,
    }),
    graveStone: laidAt([1.4, 1.4], (meters) =>
        plasterTexture({ seed: 9521, color: hex('#8a8c86'), meters, photo: 'rock' }),
    ),
    abbeyStone: tiles({
        seed: 9522,
        size: 512,
        columns: 3,
        rows: 7,
        staggered: true,
        swatches: swatches(['#8e8a7c', 4], ['#7e7b6e', 3], ['#979283', 2], ['#757464', 2]),
        groutWidth: 0.06,
        bevelWidth: 0.1,
        grout: grout('#2a2a22', 0.95),
        roughnessRange: [0.8, 0.97],
        brightnessJitter: 0.16,
        grime: 0.85,
    }),
    yewHedge: recipe(() => clippedHedgeTexture({ seed: 9523, color: hex('#0f1a12'), tip: hex('#2f4426') })),
};

/** The catacombs' soft rock and bones, and the cemetery's graves and its ruined abbey. */
export const graveMaterials = {
    /** Pale tufa, cut into galleries, stained brown where the damp comes through. */
    catacombRock: {
        kind: 'standard',
        ...textures.catacombRock,
        patches: { cover: 0.06, meters: 1.4, amount: 0.55, color: '#76593a' },
        normalScale: 1.2,
        condensation: 0.3,
    },
    /** A gallery wall cut into rows of burial niches, some bricked up with a plaster slab, some open on bones. */
    catacombLoculi: {
        kind: 'standard',
        textures: textures.catacombLoculi,
        repeatMeters: [2.8, 2.8],
        normalScale: 1.3,
        condensation: 0.2,
    },
    /** Courses of long bones laid ends out, with a course of skulls between. */
    boneStack: { kind: 'standard', textures: textures.boneStack, repeatMeters: [1.6, 1.6], normalScale: 1.4 },
    catacombFloor: {
        kind: 'standard',
        ...textures.catacombFloor,
        footstep: 'gravel',
    },
    /** Cut limestone blocks, black in the joints: tombs, arches and piers. */
    cryptStone: { kind: 'standard', textures: textures.cryptStone, repeatMeters: [1.6, 2.1], normalScale: 1.2 },
    cryptFlags: {
        kind: 'standard',
        textures: textures.cryptFlags,
        repeatMeters: [2.4, 2.4],
        footstep: 'tile',
        reflection: { intensity: 0.2 },
    },
    /** A bone, an old one, the colour of the stairs' dust. */
    bone: plain('#cfc3a0', 0.62),
    candleWax: plain('#d8cdb0', 0.5),
    /** What the dead were dressed in to be stood up: brown sacking, a grey habit, and linen gone yellow. */
    shroudBrown: plain('#2f2117', 0.97),
    shroudGrey: plain('#343330', 0.97),
    shroudLinen: plain('#6f6146', 0.95),
    /** The close pale stone the dead are carved in, and the tombs' own lids. */
    effigyStone: { ...plain('#b5a98f', 0.62), translucency: { color: '#8c8068', wrap: 0.12 } },
    /** What burns inside a lantern, seen as a flickering lump of light. */
    candleFlame: glow('#ffbd66', 6),
    /** Thread by candlelight, too thin to be worth lighting: scores of them lit as cloth is cost a frame two milliseconds. */
    bellCord: glow('#c08a4a', 0.2),
    /** The bare flame of a candle. */
    nakedFlame: { kind: 'flame', color: '#ffbd66', luminance: 6 },
    /** Headstones: grey stone gone green and black with weather. */
    graveStone: {
        kind: 'standard',
        ...textures.graveStone,
        patches: { cover: 0.07, meters: 0.8, amount: 0.83 },
        normalScale: 1.1,
    },
    /** White marble gone grey: angels, urns and the plinths under them. */
    graveMarble: { ...plain('#a9aba6', 0.55), translucency: { color: '#8c9096', wrap: 0.15 } },
    /** Ashlar of a ruined abbey, cold grey with moss in the courses. */
    abbeyStone: { kind: 'standard', textures: textures.abbeyStone, repeatMeters: [1.8, 1.2], normalScale: 1.3 },
    /** Yew hedge, black-green and clipped flat. */
    yewHedge: {
        kind: 'standard',
        textures: textures.yewHedge,
        patches: { cover: 0.35, meters: 1.1, amount: 0.35 },
        repeatMeters: [1.6, 1.6],
    },
} as const satisfies Record<string, MaterialSpec>;
