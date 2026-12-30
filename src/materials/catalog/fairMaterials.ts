import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { blackLacquerTexture, canvasTexture, corrugatedTinTexture, hoardingTexture } from '../textures/fairTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { diamondPlateTexture } from '../textures/megaTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { plankTexture } from '../textures/woodTextures';
import { glow, grout, hex, laidAt, plain, swatches, tiles } from './helpers';

/** The fairground's trodden gravel, painted again for the ragged fringe it lays over the ground beside it. */
const fairGroundMeters: Vec2 = [2.4, 2.4];
const fairGroundSurface = () =>
    photoGroundTexture({ seed: 131, color: hex('#6b5f4e'), meters: fairGroundMeters, ground: 'gravel' });

/** The overgrown park's broken tarmac under a litter of birch leaves, painted again for its fringe. */
const parkGroundMeters: Vec2 = [3, 3];
const parkGroundSurface = () =>
    photoGroundTexture({ seed: 8109, color: hex('#7d7462'), meters: parkGroundMeters, ground: 'forestFloor' });

const textures = {
    fairGround: recipe(fairGroundSurface),
    parkGround: recipe(parkGroundSurface),
    fairDeck: recipe(() => diamondPlateTexture({ seed: 8108, color: hex('#a3a8ab'), diamonds: 10 })),
    fairFence: laidAt([2.4, 2.4], (meters) =>
        plankTexture({
            seed: 132,
            color: hex('#6a5a46'),
            boards: 5,
            gap: 0.05,
            contrast: 0.35,
            wood: 'weatheredWood',
            meters,
        }),
    ),
    fairBoards: recipe(() => hoardingTexture({ seed: 8101, color: hex('#9a3a32') })),
    fairBoardsTeal: recipe(() => hoardingTexture({ seed: 8102, color: hex('#2f6f6a'), boards: 6 })),
    fairTin: recipe(() => corrugatedTinTexture({ seed: 8103, color: hex('#8d9496') })),
    fairCanvas: recipe(() => canvasTexture({ seed: 8104, color: hex('#cfc3a4') })),
    fairCanvasRed: recipe(() => canvasTexture({ seed: 8105, color: hex('#8a352e') })),
    fairCanvasBlue: recipe(() => canvasTexture({ seed: 8106, color: hex('#2f4468') })),
    fairLacquer: recipe(() => blackLacquerTexture({ seed: 8107, color: hex('#1a1517') })),
    renderRose: recipe(() => plasterTexture({ seed: 8304, color: hex('#ad8276') })),
    renderOchre: recipe(() => plasterTexture({ seed: 8305, color: hex('#b38f55') })),
    renderSage: recipe(() => plasterTexture({ seed: 8306, color: hex('#87927a') })),
    weatherboard: laidAt([2.4, 2.4], (meters) =>
        plankTexture({
            seed: 8307,
            color: hex('#7f8c88'),
            boards: 6,
            gap: 0.04,
            contrast: 0.32,
            wood: 'weatheredWood',
            meters,
        }),
    ),
    slate: tiles({
        seed: 8308,
        size: 512,
        columns: 6,
        rows: 12,
        staggered: true,
        swatches: swatches(['#3a3d42', 5], ['#33363a', 3], ['#45484c', 2], ['#3c3a36', 1]),
        groutWidth: 0.06,
        bevelWidth: 0.2,
        grout: grout('#1c1d1f', 0.95),
        roughnessRange: [0.6, 0.85],
        brightnessJitter: 0.12,
        grime: 0.8,
    }),
};

const fairGround = {
    kind: 'standard',
    textures: textures.fairGround,
    repeatMeters: fairGroundMeters,
} satisfies StandardSpec;
const parkGround = {
    kind: 'standard',
    textures: textures.parkGround,
    repeatMeters: parkGroundMeters,
    patches: { cover: 0.12, meters: 0.8, amount: 0.65, color: '#263317', roughness: -0.08 },
} satisfies StandardSpec;

/**
 * Fairgrounds and the little town round them: trampled earth, board hoardings, canvas, tin, rendered and
 * boarded house fronts, slate roofs and paint gone chalky in the weather; the leaf-strewn tarmac of a park
 * left for decades; and the tread plate and coloured lamps of a fair still running at night.
 */
export const fairMaterials = {
    fairGround,
    parkGround,
    /** Aluminium tread plate, the deck of a ride that still runs. */
    fairDeck: { kind: 'standard', textures: textures.fairDeck, repeatMeters: [1.2, 1.2], metalness: 0.7 },
    fairFence: { kind: 'standard', ...textures.fairFence },
    renderRose: {
        kind: 'standard',
        textures: textures.renderRose,
        patches: { cover: 0.07, meters: 0.9, amount: 0.73 },
        repeatMeters: [3, 3],
    },
    renderOchre: {
        kind: 'standard',
        textures: textures.renderOchre,
        patches: { cover: 0.07, meters: 0.9, amount: 0.73 },
        repeatMeters: [3, 3],
    },
    renderSage: {
        kind: 'standard',
        textures: textures.renderSage,
        patches: { cover: 0.07, meters: 0.9, amount: 0.73 },
        repeatMeters: [3, 3],
    },
    weatherboard: { kind: 'standard', ...textures.weatherboard },
    slate: { kind: 'standard', textures: textures.slate, repeatMeters: [1.2, 1.2] },
    /** The slates over the wings of an old building round its court, in the light of the open air. */
    outerSlate: { kind: 'standard', textures: textures.slate, repeatMeters: [1.2, 1.2], outside: true },
    /** The dark oak of a timber-framed house front. */
    oakBeam: plain('#3b2d22', 0.85),
    fairRed: plain('#8a2c26', 0.75),
    fairCream: plain('#d6cbb0', 0.8),
    fairTeal: plain('#2e625e', 0.7),
    fairBlue: plain('#2b4168', 0.7),
    fairYellow: plain('#c49a34', 0.7),
    /** A festoon bulb that has not lit in years. */
    deadBulb: plain('#b9ad91', 0.2),
    /** Hoarding boards, their paint chalked and flaking: red, and teal. */
    fairBoards: {
        kind: 'standard',
        textures: textures.fairBoards,
        patches: { cover: 0.13, meters: 0.55, amount: 0.72, color: '#463e34', roughness: 0.15 },
        repeatMeters: [2.4, 2.4],
    },
    fairBoardsTeal: {
        kind: 'standard',
        textures: textures.fairBoardsTeal,
        patches: { cover: 0.13, meters: 0.55, amount: 0.72, color: '#463e34', roughness: 0.15 },
        repeatMeters: [2.4, 2.4],
    },
    /** Corrugated tin sheeting, rusted from its seams. */
    fairTin: {
        kind: 'standard',
        textures: textures.fairTin,
        patches: { cover: 0.2, meters: 0.8, amount: 0.7, color: '#5e321c', roughness: 0.35 },
        repeatMeters: [2.4, 2.4],
        normalScale: 1.3,
    },
    /** Tent canvas: cream, red and blue, stained and mildewed. */
    fairCanvas: {
        kind: 'standard',
        textures: textures.fairCanvas,
        patches: { cover: 0.12, meters: 0.6, amount: 0.5, color: '#39402f' },
        repeatMeters: [1.6, 1.6],
    },
    fairCanvasRed: {
        kind: 'standard',
        textures: textures.fairCanvasRed,
        patches: { cover: 0.12, meters: 0.6, amount: 0.45, color: '#2a2a20' },
        repeatMeters: [1.6, 1.6],
    },
    fairCanvasBlue: {
        kind: 'standard',
        textures: textures.fairCanvasBlue,
        patches: { cover: 0.12, meters: 0.6, amount: 0.45, color: '#252a22' },
        repeatMeters: [1.6, 1.6],
    },
    /** The black face of a ghost train, blistered. */
    fairLacquer: { kind: 'standard', textures: textures.fairLacquer, repeatMeters: [1.2, 1.2] },
    fairPlum: plain('#4a2a44', 0.6),
    fairGreen: plain('#3d5a3a', 0.7),
    fairBone: plain('#cfc6ae', 0.65),
    fairSoot: plain('#1b1618', 0.5),
    /** A mirror gone grey and blotched, curved so it bends what it shows. */
    fairMirror: { ...plain('#aab5bb', 0.05, 1), mirror: { blur: 1.8 } },
    /** Sign lights: dim abstract glyphs, amber, red and cold white. */
    fairSignAmber: glow('#ffb54a', 3.4),
    fairSignRed: glow('#ff4a3a', 3.4),
    fairSignCold: glow('#cfe6ff', 3),
    /** The coloured air under a spotlight over a ride in the fair under the roof. */
    spotMagenta: { kind: 'volume', color: '#ff5fd2', intensity: 0.1 },
    spotCyan: { kind: 'volume', color: '#5fe4ff', intensity: 0.1 },
    spotAmber: { kind: 'volume', color: '#ffb36a', intensity: 0.08 },
    /** A clown's greasepaint: white face, red nose and lips, and the dark of the eyes. */
    clownWhite: plain('#e8e2d4', 0.45),
    clownRed: plain('#b3191c', 0.4),
} as const satisfies Record<string, MaterialSpec>;
