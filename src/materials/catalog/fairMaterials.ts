import { type MaterialSpec, recipe } from '../materialSpec';
import { blackLacquerTexture, canvasTexture, corrugatedTinTexture, hoardingTexture } from '../textures/fairTextures';
import { gravelTexture } from '../textures/groundTextures';
import { plankTexture } from '../textures/patternTextures';
import { glow, hex, plain } from './helpers';

const textures = {
    fairGround: recipe(() => gravelTexture({ seed: 131, color: hex('#6b5f4e') })),
    fairFence: recipe(() => plankTexture({ seed: 132, color: hex('#6a5a46'), boards: 5, gap: 0.05, contrast: 0.35 })),
    fairBoards: recipe(() => hoardingTexture({ seed: 8101, color: hex('#9a3a32') })),
    fairBoardsTeal: recipe(() => hoardingTexture({ seed: 8102, color: hex('#2f6f6a'), boards: 6 })),
    fairTin: recipe(() => corrugatedTinTexture({ seed: 8103, color: hex('#8d9496') })),
    fairCanvas: recipe(() => canvasTexture({ seed: 8104, color: hex('#cfc3a4') })),
    fairCanvasRed: recipe(() => canvasTexture({ seed: 8105, color: hex('#8a352e') })),
    fairCanvasBlue: recipe(() => canvasTexture({ seed: 8106, color: hex('#2f4468') })),
    fairLacquer: recipe(() => blackLacquerTexture({ seed: 8107, color: hex('#1a1517') })),
};

/** An abandoned fairground: trampled earth, board hoardings, canvas, tin, and paint gone chalky in the weather. */
export const fairMaterials = {
    fairGround: { kind: 'standard', textures: textures.fairGround, repeatMeters: [2.4, 2.4] },
    fairFence: { kind: 'standard', textures: textures.fairFence, repeatMeters: [2.4, 2.4] },
    fairRed: plain('#8a2c26', 0.75),
    fairCream: plain('#d6cbb0', 0.8),
    fairTeal: plain('#2e625e', 0.7),
    fairBlue: plain('#2b4168', 0.7),
    fairYellow: plain('#c49a34', 0.7),
    /** A festoon bulb that has not lit in years. */
    deadBulb: plain('#b9ad91', 0.2),
    /** Hoarding boards, their paint chalked and flaking: red, and teal. */
    fairBoards: { kind: 'standard', textures: textures.fairBoards, repeatMeters: [2.4, 2.4] },
    fairBoardsTeal: { kind: 'standard', textures: textures.fairBoardsTeal, repeatMeters: [2.4, 2.4] },
    /** Corrugated tin sheeting, rusted from its seams. */
    fairTin: { kind: 'standard', textures: textures.fairTin, repeatMeters: [2.4, 2.4], normalScale: 1.3 },
    /** Tent canvas: cream, red and blue, stained and mildewed. */
    fairCanvas: { kind: 'standard', textures: textures.fairCanvas, repeatMeters: [1.6, 1.6] },
    fairCanvasRed: { kind: 'standard', textures: textures.fairCanvasRed, repeatMeters: [1.6, 1.6] },
    fairCanvasBlue: { kind: 'standard', textures: textures.fairCanvasBlue, repeatMeters: [1.6, 1.6] },
    /** The black face of a ghost train, blistered. */
    fairLacquer: { kind: 'standard', textures: textures.fairLacquer, repeatMeters: [1.2, 1.2] },
    fairPlum: plain('#4a2a44', 0.6),
    fairGreen: plain('#3d5a3a', 0.7),
    fairBone: plain('#cfc6ae', 0.65),
    fairSoot: plain('#1b1618', 0.5),
    /** A mirror gone grey and blotched, curved so it bends what it shows. */
    fairMirror: plain('#aab5bb', 0.05, 1),
    /** Sign lights: dim abstract glyphs, amber, red and cold white. */
    fairSignAmber: glow('#ffb54a', 3.4),
    fairSignRed: glow('#ff4a3a', 3.4),
    fairSignCold: glow('#cfe6ff', 3),
} as const satisfies Record<string, MaterialSpec>;
