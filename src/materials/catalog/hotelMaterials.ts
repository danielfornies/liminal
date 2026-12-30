import { type MaterialSpec, recipe } from '../materialSpec';
import {
    boiserieTexture,
    fadedPaperTexture,
    groovedPlyTexture,
    lozengePaperTexture,
    mattedCarpetTexture,
    ogeeCarpetTexture,
    ogeeDamaskTexture,
} from '../textures/hotelTextures';
import { ceilingTileTexture } from '../textures/panelTextures';
import { marbleTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { raisedPanelTexture, woodTexture } from '../textures/woodTextures';
import { grout, hex, laidAt, plain, swatches, tiles } from './helpers';

/** The height of the hotel's dado, which its panelling is drawn to and its wallpaper starts from. */
const dado = 1;

/** The veneer of a door, its grain upright. */
const veneer = (seed: number, color: string) =>
    laidAt([1.1, 2.2], (meters) => woodTexture({ seed, color: hex(color), upright: true, contrast: 0.24, meters }));

const textures = {
    doorMahogany: veneer(8330, '#5f2a1b'),
    doorWalnut: veneer(8331, '#5a3a24'),
    doorOak: veneer(8332, '#94693b'),
    doorBlack: veneer(8333, '#2c2320'),
    doorTeak: veneer(8334, '#8a5228'),
    doorPaint: recipe(() => plasterTexture({ seed: 8335, color: hex('#76765c') })),
    walnut: laidAt([0.8, dado], (meters) => raisedPanelTexture({ seed: 8301, color: hex('#5b3a22'), meters })),
    mahogany: laidAt([0.8, dado], (meters) => raisedPanelTexture({ seed: 8302, color: hex('#5a2418'), meters })),
    honeyOak: laidAt([0.8, dado], (meters) => raisedPanelTexture({ seed: 8303, color: hex('#8f6638'), meters })),
    blackwood: laidAt([0.8, dado], (meters) =>
        raisedPanelTexture({ seed: 8304, color: hex('#2b211c'), contrast: 0.16, meters }),
    ),
    ivoryDado: laidAt([1.2, dado], (meters) =>
        boiserieTexture({ seed: 8305, paint: hex('#e6dcc6'), gilt: hex('#c39a4a'), meters, foot: 0 }),
    ),
    ivory: laidAt([1.2, 2.1], (meters) =>
        boiserieTexture({ seed: 8306, paint: hex('#ebe3d0'), gilt: hex('#c39a4a'), meters, foot: dado }),
    ),
    burgundySilk: recipe(() => ogeeDamaskTexture({ seed: 8307, ground: hex('#6b2229'), ink: hex('#8c3f40') })),
    midnightSilk: recipe(() => ogeeDamaskTexture({ seed: 8308, ground: hex('#22365a'), ink: hex('#46618f') })),
    emeraldSilk: recipe(() => ogeeDamaskTexture({ seed: 8309, ground: hex('#123f33'), ink: hex('#8f7f4a') })),
    emeraldPile: recipe(() => ogeeCarpetTexture({ seed: 8310, ground: hex('#0f2f28'), ink: hex('#a98a48') })),
    creamMarble: recipe(() =>
        marbleTexture({ seed: 8311, base: hex('#efe7d6'), vein: hex('#b59a72'), alternate: hex('#4a3126'), slabs: 4 }),
    ),
    lozenges: recipe(() =>
        lozengePaperTexture({
            seed: 8312,
            inks: [hex('#5c3a1e'), hex('#b4662a'), hex('#d9a24c'), hex('#e6d3a2')],
        }),
    ),
    brownPly: recipe(() => groovedPlyTexture({ seed: 8313, color: hex('#7a5432') })),
    darkPly: recipe(() => groovedPlyTexture({ seed: 8314, color: hex('#4d3a29') })),
    rustPile: recipe(() => mattedCarpetTexture({ seed: 8315, color: hex('#6d3f22') })),
    mudPile: recipe(() => mattedCarpetTexture({ seed: 8316, color: hex('#51452f') })),
    greenPile: recipe(() => mattedCarpetTexture({ seed: 8317, color: hex('#3c4636') })),
    yellowedPaper: laidAt([2.12, 2.1], (meters) =>
        fadedPaperTexture({ seed: 8318, ground: hex('#b3a06f'), sprig: hex('#7a5a3a'), meters }),
    ),
    ashenPaper: laidAt([2.12, 2.1], (meters) =>
        fadedPaperTexture({ seed: 8319, ground: hex('#8f9c86'), sprig: hex('#5b5348'), meters }),
    ),
    dadoGloss: recipe(() => plasterTexture({ seed: 8320, color: hex('#56614f') })),
    ceilingTiles: recipe(() => ceilingTileTexture(8321)),
    rawPile: recipe(() => mattedCarpetTexture({ seed: 8322, color: hex('#46251d') })),
    charredPile: recipe(() => mattedCarpetTexture({ seed: 8323, color: hex('#26211d') })),
    flayedFlock: recipe(() => ogeeDamaskTexture({ seed: 8324, ground: hex('#58221f'), ink: hex('#3a1414') })),
    scorchedPaper: laidAt([2.12, 2.1], (meters) =>
        fadedPaperTexture({ seed: 8325, ground: hex('#857a66'), sprig: hex('#4a3a2c'), meters }),
    ),
    scorchedPly: recipe(() => groovedPlyTexture({ seed: 8326, color: hex('#2b2019') })),
    scabbedPaint: recipe(() => plasterTexture({ seed: 8336, color: hex('#5a2f28') })),
    grimyTile: tiles({
        seed: 8340,
        columns: 8,
        swatches: swatches(['#b9bfa6', 8], ['#adb39a', 4], ['#8d8f78', 1]),
        groutWidth: 0.07,
        grout: grout('#3b3526'),
        roughnessRange: [0.2, 0.55],
        grime: 0.9,
    }),
    grimyFloor: tiles({
        seed: 8341,
        columns: 10,
        swatches: swatches(['#77705a', 6], ['#686049', 4], ['#4b4433', 2]),
        groutWidth: 0.09,
        grout: grout('#241f16'),
        roughnessRange: [0.35, 0.7],
        grime: 0.9,
    }),
    tanTile: tiles({
        seed: 8342,
        columns: 7,
        swatches: swatches(['#c9a878', 8], ['#bf9b69', 4], ['#a98350', 2]),
        groutWidth: 0.05,
        grout: grout('#7a6244'),
        roughnessRange: [0.08, 0.22],
        grime: 0.3,
    }),
    brownMosaic: tiles({
        seed: 8343,
        columns: 24,
        swatches: swatches(['#6a4226', 5], ['#7d5230', 4], ['#a5713f', 2]),
        groutWidth: 0.12,
        grout: grout('#3f2d1e'),
        roughnessRange: [0.15, 0.4],
        grime: 0.3,
    }),
};

/** What the hotel is done out in, from its worst storeys to its best (`design/hotelStars.ts`). */
export const hotelMaterials = {
    /** Dados of raised panels, in four woods. */
    hotelWalnut: { kind: 'standard', ...textures.walnut, clearcoat: { amount: 0.12, roughness: 0.3 } },
    hotelMahogany: { kind: 'standard', ...textures.mahogany, clearcoat: { amount: 0.12, roughness: 0.28 } },
    hotelHoneyOak: { kind: 'standard', ...textures.honeyOak },
    hotelBlackwood: { kind: 'standard', ...textures.blackwood, clearcoat: { amount: 0.3, roughness: 0.18 } },
    /** The doors of its rooms, and whatever else is joinery all through. */
    hotelDoorMahogany: { kind: 'standard', ...textures.doorMahogany, clearcoat: { amount: 0.12, roughness: 0.28 } },
    hotelDoorWalnut: { kind: 'standard', ...textures.doorWalnut, clearcoat: { amount: 0.12, roughness: 0.28 } },
    hotelDoorOak: { kind: 'standard', ...textures.doorOak },
    hotelDoorBlack: { kind: 'standard', ...textures.doorBlack, clearcoat: { amount: 0.3, roughness: 0.18 } },
    hotelDoorTeak: { kind: 'standard', ...textures.doorTeak },
    hotelDoorChipped: {
        kind: 'standard',
        textures: textures.doorPaint,
        patches: { cover: 0.2, meters: 0.3, amount: 0.8, color: '#2f2417' },
        repeatMeters: [2, 2],
        roughness: 0.5,
    },
    hotelIvoryDado: { kind: 'standard', ...textures.ivoryDado },
    hotelIvory: { kind: 'standard', ...textures.ivory },
    hotelBurgundySilk: { kind: 'standard', textures: textures.burgundySilk, repeatMeters: [0.86, 1.18] },
    hotelMidnightSilk: { kind: 'standard', textures: textures.midnightSilk, repeatMeters: [0.86, 1.18] },
    hotelEmeraldSilk: { kind: 'standard', textures: textures.emeraldSilk, repeatMeters: [0.86, 1.18] },
    hotelEmeraldPile: {
        kind: 'standard',
        textures: textures.emeraldPile,
        repeatMeters: [2.4, 2.4],
        footstep: 'carpet',
    },
    hotelCreamMarble: {
        kind: 'standard',
        textures: textures.creamMarble,
        repeatMeters: [3.2, 3.2],
        footstep: 'tile',
        reflection: { intensity: 1 },
        normalScale: 0.3,
    },
    hotelLozenges: {
        kind: 'standard',
        textures: textures.lozenges,
        patches: { cover: 0.08, meters: 0.9, amount: 0.35, color: '#4a351c' },
        repeatMeters: [0.9, 0.9],
    },
    hotelBrownPly: { kind: 'standard', textures: textures.brownPly, repeatMeters: [1.2, 1] },
    hotelDarkPly: {
        kind: 'standard',
        textures: textures.darkPly,
        patches: { cover: 0.22, meters: 0.5, amount: 0.5, color: '#1d160f' },
        repeatMeters: [1.2, 1],
    },
    hotelRustPile: {
        kind: 'standard',
        textures: textures.rustPile,
        patches: { cover: 0.1, meters: 1.1, amount: 0.35 },
        repeatMeters: [2.2, 2.2],
        footstep: 'carpet',
    },
    hotelMudPile: {
        kind: 'standard',
        textures: textures.mudPile,
        patches: { cover: 0.32, meters: 1.3, amount: 0.6, color: '#1a140c' },
        repeatMeters: [2.2, 2.2],
        footstep: 'carpet',
    },
    hotelGreenPile: {
        kind: 'standard',
        textures: textures.greenPile,
        patches: { cover: 0.32, meters: 1.3, amount: 0.6, color: '#12140e' },
        repeatMeters: [2.2, 2.2],
        footstep: 'carpet',
    },
    /** Paper that has soaked up what came through the wall behind it. */
    hotelYellowedPaper: {
        kind: 'standard',
        ...textures.yellowedPaper,
        patches: { cover: 0.3, meters: 1.1, amount: 0.6, color: '#3d2c12' },
    },
    hotelAshenPaper: {
        kind: 'standard',
        ...textures.ashenPaper,
        patches: { cover: 0.34, meters: 1.2, amount: 0.62, color: '#1f2417' },
    },
    /** Flock hanging off its plaster, the pile it stood on, and a door in the same paint. */
    hotelFlayedFlock: {
        kind: 'standard',
        textures: textures.flayedFlock,
        patches: { cover: 0.17, meters: 0.42, amount: 0.72, color: '#6f6252', roughness: 0.3 },
        repeatMeters: [0.86, 1.18],
    },
    hotelRawPile: {
        kind: 'standard',
        textures: textures.rawPile,
        patches: { cover: 0.4, meters: 1.4, amount: 0.75, color: '#100907' },
        repeatMeters: [2.2, 2.2],
        footstep: 'carpet',
    },
    hotelDoorScabbed: {
        kind: 'standard',
        textures: textures.scabbedPaint,
        patches: { cover: 0.16, meters: 0.12, amount: 0.7, color: '#1c120e' },
        repeatMeters: [2, 2],
        roughness: 0.55,
    },
    /** What a fire left of a storey: soot up the paper, the ply charred, the pile melted flat. */
    hotelScorchedPaper: {
        kind: 'standard',
        ...textures.scorchedPaper,
        patches: { cover: 0.52, meters: 1.7, amount: 0.92, color: '#0e0b09' },
    },
    hotelScorchedPly: {
        kind: 'standard',
        textures: textures.scorchedPly,
        patches: { cover: 0.55, meters: 0.8, amount: 0.85, color: '#090706' },
        repeatMeters: [1.2, 1],
    },
    hotelScorchedTile: {
        kind: 'standard',
        textures: textures.ceilingTiles,
        color: '#8a8072',
        patches: { cover: 0.55, meters: 1.6, amount: 0.92, color: '#0c0a09' },
        repeatMeters: [1.2, 1.2],
    },
    hotelCharredPile: {
        kind: 'standard',
        textures: textures.charredPile,
        patches: { cover: 0.4, meters: 1.2, amount: 0.8, color: '#080706', roughness: -0.25 },
        repeatMeters: [2.2, 2.2],
        footstep: 'carpet',
    },
    hotelDoorScorched: {
        kind: 'standard',
        textures: textures.doorPaint,
        patches: { cover: 0.7, meters: 1.1, amount: 0.88, color: '#14100d' },
        repeatMeters: [2, 2],
        roughness: 0.75,
    },
    /** Shop dummies out of a store room: the paint crazed all over, bare plaster or what was once the colour of skin. */
    dummyPlaster: {
        ...plain('#94866a', 0.86),
        solid: { pattern: 'crackle', color: '#2a1f14', scale: 17, amount: 0.5 },
        grime: 0.3,
    },
    dummyFlesh: {
        ...plain('#7d6250', 0.74),
        solid: { pattern: 'crackle', color: '#24170f', scale: 19, amount: 0.5 },
        grime: 0.27,
    },
    /** Institution green to elbow height, chipped. */
    hotelDadoGloss: {
        kind: 'standard',
        textures: textures.dadoGloss,
        patches: { cover: 0.16, meters: 0.35, amount: 0.75, color: '#8a8470' },
        repeatMeters: [2, 2],
        roughness: 0.45,
    },
    /** Lay-in tiles that have had a bath leak through them more than once. */
    hotelStainedTile: {
        kind: 'standard',
        textures: textures.ceilingTiles,
        color: '#d2c7a6',
        patches: { cover: 0.26, meters: 1, amount: 0.55, color: '#6a4a1e' },
        repeatMeters: [1.2, 1.2],
    },
    /** Its bathrooms, where they are not as good as anyone's: black in the joints at one star, tan and avocado at two. */
    hotelGrimyTile: {
        kind: 'standard',
        textures: textures.grimyTile,
        patches: { cover: 0.24, meters: 0.5, amount: 0.6, color: '#2c2a18' },
        repeatMeters: [1.2, 1.2],
    },
    hotelGrimyFloor: {
        kind: 'standard',
        textures: textures.grimyFloor,
        patches: { cover: 0.3, meters: 0.6, amount: 0.6, color: '#15130c' },
        repeatMeters: [1.5, 1.5],
        footstep: 'tile',
    },
    hotelTanTile: { kind: 'standard', textures: textures.tanTile, repeatMeters: [1.05, 1.05] },
    hotelBrownMosaic: {
        kind: 'standard',
        textures: textures.brownMosaic,
        repeatMeters: [1.2, 1.2],
        footstep: 'tile',
    },
    hotelStainedWare: plain('#b5ab86', 0.5),
    hotelAvocadoWare: plain('#7f8a4c', 0.22),
    /** The plates room numbers stand on, and the numbers of the cheapest: plastic, enamel and ink. */
    hotelPlateBrown: plain('#3a2a1c', 0.5),
    hotelPlateIvory: plain('#efe6d2', 0.3),
    hotelNumberWhite: plain('#d8d2c0', 0.6),
} as const satisfies Record<string, MaterialSpec>;
