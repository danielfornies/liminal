import { type MaterialSpec, recipe } from '../materialSpec';
import { chainLinkTexture } from '../textures/fenceTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { carpetTexture, plasterTexture } from '../textures/surfaceTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

const textures = {
    blackWall: recipe(() => plasterTexture({ seed: 9801, color: hex('#0e0c12') })),
    stickyFloor: recipe(() => plasterTexture({ seed: 9802, color: hex('#17121c') })),
    plumCarpet: recipe(() => carpetTexture({ seed: 9803, color: hex('#2c0f2a') })),
    warehouseBrick: tiles({
        seed: 9804,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#3a2a28', 5], ['#2f2220', 4], ['#463330', 2], ['#231a1a', 3]),
        groutWidth: 0.08,
        bevelWidth: 0.04,
        grout: grout('#16110f', 0.9),
        roughnessRange: [0.4, 0.85],
        grime: 0.9,
    }),
    warehouseSlab: laidAt([4, 4], (meters) =>
        boardFormedConcreteTexture({ seed: 9805, color: hex('#46454a'), boards: 3, meters }),
    ),
    toiletTile: tiles({
        seed: 9806,
        size: 512,
        columns: 6,
        rows: 6,
        swatches: swatches(['#1c2a2a', 4], ['#223232', 3], ['#162222', 2]),
        groutWidth: 0.03,
        bevelWidth: 0.02,
        grout: grout('#0a0f10', 0.9),
        roughnessRange: [0.15, 0.5],
        grime: 1,
    }),
    chainLink: recipe(() => chainLinkTexture({ color: hex('#8d9298') })),
    mirrorBall: tiles({
        seed: 9807,
        size: 256,
        columns: 16,
        rows: 16,
        swatches: swatches(['#e8ecf4', 4], ['#c8ced8', 3], ['#f6f8fc', 2], ['#9aa2b2', 2]),
        groutWidth: 0.12,
        bevelWidth: 0.05,
        grout: grout('#202228', 0.5),
        roughnessRange: [0.04, 0.2],
        brightnessJitter: 0.2,
        grime: 0,
    }),
};

/** The club's black walls, mirrors, lit floors and lasers. */
export const clubMaterials = {
    /** Black-painted plaster: the walls of every room that hides what it is made of. */
    clubBlack: {
        kind: 'standard',
        textures: textures.blackWall,
        patches: { cover: 0.07, meters: 0.8, amount: 0.39 },
        repeatMeters: [2.5, 2.5],
    },
    /** A dance floor's black lacquer, polished like a pond at night: every beam and lamp lies in it. */
    clubFloor: {
        kind: 'standard',
        textures: textures.stickyFloor,
        patches: { cover: 0.07, meters: 0.9, amount: 0.83 },
        repeatMeters: [3, 3],
        roughness: 0.14,
        reflection: { intensity: 0.7 },
        footstep: 'concrete',
    },
    clubCarpet: {
        kind: 'standard',
        textures: textures.plumCarpet,
        repeatMeters: [2, 2],
        footstep: 'carpet',
    },
    /** Raw brick painted over so many times its joints are soft. */
    clubBrick: { kind: 'standard', textures: textures.warehouseBrick, repeatMeters: [1, 1] },
    /** Board-marked concrete for a warehouse floor and ceiling, gone dark and slick with years of spilt drink. */
    clubSlab: {
        kind: 'standard',
        ...textures.warehouseSlab,
        patches: { cover: 0.09, meters: 1.6, amount: 0.35 },
        roughness: 0.38,
        reflection: { intensity: 0.4 },
        footstep: 'concrete',
    },
    clubToiletTile: {
        kind: 'standard',
        textures: textures.toiletTile,
        repeatMeters: [1.5, 1.5],
        reflection: { intensity: 0.4 },
        footstep: 'tile',
    },
    /** Mirror: dark glass backed with silver, a sheen of whatever lights are about. */
    clubMirror: { ...plain('#aab0c4', 0.05, 0.45), mirror: { blur: 0.8 } },
    /** Black steel truss and rigging. */
    clubTruss: plain('#34373d', 0.45, 0.9),
    /** Steel mesh stretched over the frames of the cages. */
    chainLink: {
        kind: 'standard',
        textures: textures.chainLink,
        repeatMeters: [0.44, 0.44],
        metalness: 0.6,
        cutout: true,
        castShadow: false,
    },
    clubSpeaker: plain('#0a0a0c', 0.7),
    clubSpeakerCone: plain('#18181c', 0.5),
    /** Plum velvet booths and cord. */
    clubVelvet: plain('#4a0c3a', 0.92),
    /** The hot pink of an island club's cushions. */
    magentaCloth: plain('#d01f78', 0.85),
    clubRope: plain('#8a0f2a', 0.7),
    /** The black every frozen dancer is cast in, glossy enough that the lights run over it as they change. */
    clubStatue: plain('#030204', 0.26),
    /** The pale, faintly fleshy wax the dancers who have run together are cast in, so they stand out of the crowd. */
    clubWax: plain('#cdb4aa', 0.3),
    /** The ball of mirror tiles. */
    clubMirrorBall: { kind: 'standard', textures: textures.mirrorBall, repeatMeters: [0.5, 0.5], metalness: 1 },
    /** A tile of the lit floor, a cell of the LED wall: they step through colours as their light does. */
    discoTile: glow('#ff2fd0', 6),
    ledPanel: glow('#30e0ff', 5),
    ledStrip: glow('#ff3a9a', 8),
    strobeLamp: glow('#ffffff', 22),
    /** A dot of the ceiling of LEDs, and a bar of light set into the ceiling. */
    ledDot: glow('#c040ff', 9),
    ledBar: glow('#5a70ff', 10),
    /** A blinder's lamp: bright enough to burn its shape on the dark when it flashes. */
    blinderLamp: glow('#fff0d8', 40),
    /** A hatch of red light over a door, a bar of it along a corridor. */
    clubRedLight: glow('#ff1a2a', 5),
    /** The last of the dusk over an island's open roof, the stars in it, and a cold night behind steel shutters. */
    islandDusk: glow('#2a1a6a', 0.9),
    islandStar: glow('#ffffff', 5),
    shutterLight: glow('#9fc4ea', 1.5),
    lavaLamp: glow('#ff7a28', 3),
    /** Lasers: beams of one colour through the haze, burning so bright the air round them glares, */
    laserGreen: { kind: 'volume', color: '#38ff60', intensity: 3.6 },
    laserRed: { kind: 'volume', color: '#ff2a30', intensity: 3.4 },
    laserViolet: { kind: 'volume', color: '#a040ff', intensity: 4.2 },
    laserCyan: { kind: 'volume', color: '#30e8ff', intensity: 3.4 },
    /** and the point of each where it lands, and the lens it leaves. */
    laserGreenSpot: glow('#38ff60', 12),
    laserRedSpot: glow('#ff2a30', 12),
    laserVioletSpot: glow('#a040ff', 14),
    laserCyanSpot: glow('#30e8ff', 12),
    /** A moving head's beam and the cloud of smoke a machine leaves behind it. */
    beamWhite: { kind: 'volume', color: '#e8ecff', intensity: 0.26 },
    /** The beams a mirror ball throws off, and a jet of CO2 lit from within. */
    beamGlare: { kind: 'volume', color: '#dfe6ff', intensity: 0.6 },
    co2Plume: { kind: 'volume', color: '#e6ecff', intensity: 0.45 },
    clubSmoke: { kind: 'volume', color: '#a090c8', intensity: 0.04 },
    /** A smoke machine's billows rolling over the floor, thick enough to catch whatever light crosses them. */
    partySmoke: { kind: 'volume', color: '#c0b0ff', intensity: 0.07 },
} as const satisfies Record<string, MaterialSpec>;
