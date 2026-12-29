import { type MaterialSpec, recipe } from '../materialSpec';
import { screenPicturesTexture } from '../textures/screenTextures';
import { glow, grout, plain, swatches, tiles } from './helpers';

const textures = {
    raisedFloor: tiles({
        seed: 9951,
        size: 512,
        columns: 4,
        swatches: swatches(['#3b444b', 5], ['#363f46', 4], ['#414b52', 2]),
        groutWidth: 0.012,
        bevelWidth: 0.008,
        grout: grout('#0d1114', 0.9),
        roughnessRange: [0.3, 0.48],
        brightnessJitter: 0.07,
        grime: 0.18,
    }),
    raisedFloorPale: tiles({
        seed: 9952,
        size: 512,
        columns: 4,
        swatches: swatches(['#a8adae', 5], ['#a0a6a8', 4], ['#b1b5b4', 2]),
        groutWidth: 0.012,
        bevelWidth: 0.008,
        grout: grout('#4b5154', 0.9),
        roughnessRange: [0.3, 0.5],
        brightnessJitter: 0.05,
        grime: 0.22,
    }),
    framePanel: tiles({
        seed: 9953,
        size: 512,
        columns: 2,
        rows: 2,
        swatches: swatches(['#2a3238', 4], ['#262d33', 3], ['#2f383e', 2]),
        groutWidth: 0.012,
        bevelWidth: 0.01,
        grout: grout('#0b0e10', 0.9),
        roughnessRange: [0.42, 0.6],
        brightnessJitter: 0.07,
        grime: 0.2,
    }),
    framePanelPale: tiles({
        seed: 9954,
        size: 512,
        columns: 2,
        rows: 2,
        swatches: swatches(['#c3c9ca', 5], ['#bbc2c4', 3], ['#cacecd', 2]),
        groutWidth: 0.01,
        bevelWidth: 0.008,
        grout: grout('#6d7679', 0.8),
        roughnessRange: [0.32, 0.5],
        brightnessJitter: 0.04,
        grime: 0.15,
    }),
    frameEnamel: tiles({
        seed: 9955,
        size: 512,
        columns: 2,
        rows: 1,
        swatches: swatches(['#b9b19a', 4], ['#b2aa93', 3], ['#beb7a2', 2]),
        groutWidth: 0.01,
        bevelWidth: 0.008,
        grout: grout('#6b6554', 0.85),
        roughnessRange: [0.4, 0.6],
        brightnessJitter: 0.05,
        grime: 0.35,
    }),
    screenPictures: recipe(() => screenPicturesTexture(9956)),
};

/**
 * The mainframe: floors of lifted panels, walls that are the sides of machines, and what glows on them. Nearly all of it
 * is flat paint and plain light, so a maze of racks is drawn in a handful of draws, however many lamps blink on it.
 */
export const mainframeMaterials = {
    raisedFloor: {
        kind: 'standard',
        textures: textures.raisedFloor,
        repeatMeters: [2.4, 2.4],
        footstep: 'metal',
        reflection: { intensity: 0.45 },
    },
    raisedFloorPale: {
        kind: 'standard',
        textures: textures.raisedFloorPale,
        repeatMeters: [2.4, 2.4],
        footstep: 'metal',
        reflection: { intensity: 0.4 },
    },
    framePanel: { kind: 'standard', textures: textures.framePanel, repeatMeters: [2.4, 2.4] },
    framePanelPale: { kind: 'standard', textures: textures.framePanelPale, repeatMeters: [2.4, 2.4] },
    frameEnamel: { kind: 'standard', textures: textures.frameEnamel, repeatMeters: [2.4, 2.4] },
    frameCeiling: plain('#14191d', 0.8),
    frameTeak: plain('#5c3d26', 0.5),
    /** What the first machines were enamelled in, a colour to a hall. */
    driveCream: plain('#c6bea8', 0.42),
    driveBlue: plain('#2c5a78', 0.4),
    driveOrange: plain('#a9502a', 0.42),
    driveGreen: plain('#4c6b5a', 0.42),
    /** Tape wound on its reel, thousands of turns of it. */
    tapeBrown: plain('#5a3b2a', 0.3),
    punchCard: plain('#d3c49c', 0.85),
    /** The cold blue of whatever cools the machines, under the floor and up their sides. */
    coolantGlow: glow('#35c8ff', 1.9),
    /** The small lamps of the racks. They burn low, or their colour is lost in their own glare. */
    rackGreen: glow('#12f25c', 1.5),
    rackBlue: glow('#2f8dff', 1.9),
    rackAmber: glow('#ff8c12', 1.6),
    rackRed: glow('#ff2616', 1.7),
    rackWhite: glow('#e9f4ff', 1.5),
    /** The incandescent lamps of the first machines, behind orange caps. */
    panelLamp: glow('#ff7f1f', 1.7),
    /** What a slab of memory shines with while it holds something, and what it is once it does not. */
    memoryRed: glow('#ff0a00', 0.26),
    memoryEmber: glow('#ff2400', 0.34),
    memoryGlass: plain('#2b2f35', 0.1, 0.2),
    /** Sixteen pictures of what screens show, four by four: see `screenPictures` in `props/mainframeProps.ts`. */
    screenPictures: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 1.7,
        textures: textures.screenPictures,
        repeatMeters: [1, 1],
    },
} as const satisfies Record<string, MaterialSpec>;
