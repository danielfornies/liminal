import { type MaterialSpec, recipe } from '../materialSpec';
import { diffuserTexture, windowPaneTexture } from '../textures/panelTextures';
import { fabricTexture, plasterTexture } from '../textures/surfaceTextures';
import { woodTexture } from '../textures/woodTextures';
import { glow, hex, laidAt, plain } from './helpers';

const textures = {
    plaster: laidAt([2.5, 2.5], (meters) => plasterTexture({ seed: 21, color: hex('#e6e2d8'), meters })),
    concrete: laidAt([2, 2], (meters) =>
        plasterTexture({ seed: 23, color: hex('#a9a69e'), meters, photo: 'concrete' }),
    ),
    darkPaint: laidAt([2.5, 2.5], (meters) => plasterTexture({ seed: 33, color: hex('#2a2c30'), meters })),
    teak: laidAt([1.5, 1.5], (meters) => woodTexture({ seed: 27, color: hex('#8a5a33'), contrast: 0.25, meters })),
    laminate: laidAt([1.6, 1.6], (meters) => woodTexture({ seed: 28, color: hex('#c7a77d'), contrast: 0.1, meters })),
    fabric: laidAt([0.6, 0.6], (meters) => fabricTexture({ seed: 29, color: hex('#7c838c'), meters })),
    fabricDark: laidAt([0.4, 0.4], (meters) => fabricTexture({ seed: 30, color: hex('#3c3f46'), meters })),
    windowPanes: recipe(() => windowPaneTexture(2, 4)),
    diffuser: recipe(() => diffuserTexture()),
};

/** Surfaces every theme uses: plaster, metals, plastics, glass, light sources, neon and glowing air. */
export const coreMaterials = {
    plasterWall: {
        kind: 'standard',
        ...textures.plaster,
        patches: { cover: 0.07, meters: 0.8, amount: 0.21 },
    },
    plaster: {
        kind: 'standard',
        ...textures.plaster,
        patches: { cover: 0.07, meters: 0.9, amount: 0.21 },
        repeatMeters: [3, 3],
    },
    concrete: {
        kind: 'standard',
        ...textures.concrete,
        patches: { cover: 0.07, meters: 0.8, amount: 0.39 },
        puddles: true,
    },
    darkPaint: {
        kind: 'standard',
        ...textures.darkPaint,
        patches: { cover: 0.07, meters: 0.8, amount: 0.54 },
    },
    doorFrame: plain('#d9d3c2', 0.5),
    teak: { kind: 'standard', ...textures.teak },
    laminate: { kind: 'standard', ...textures.laminate },
    fabric: { kind: 'standard', ...textures.fabric },
    fabricDark: { kind: 'standard', ...textures.fabricDark },
    frame: plain('#2a2e2f', 0.5, 0.6),
    metalPaint: plain('#8d9592', 0.45, 0.3),
    metalDark: plain('#2b2d30', 0.4, 0.7),
    metalRust: plain('#5b3a2a', 0.8, 0.4),
    chrome: plain('#e6e9ec', 0.08, 1),
    brass: plain('#c9a45a', 0.25, 1),
    gold: plain('#e4bf63', 0.18, 1),
    /** The dust of the moon, which is darker close to than it looks from here. */
    moonDust: plain('#b4aea0', 0.96),
    rubber: plain('#151516', 0.85),
    plasticWhite: plain('#e9e8e2', 0.35),
    plasticBeige: plain('#cdc4a8', 0.45),
    plasticRed: plain('#a3221d', 0.4),
    plasticYellow: plain('#d8a521', 0.4),
    screen: plain('#0b0f10', 0.12),
    terracotta: plain('#a2563a', 0.8),
    leaf: { ...plain('#3f6b35', 0.6), sway: 0.05 },
    /** The lit side of a great leaf, and the ribs under its skin. */
    leafPale: { ...plain('#6d9a48', 0.55), sway: 0.05 },
    cardboard: plain('#a88358', 0.9),
    sky: { kind: 'emissive', color: '#e9f6ff', luminance: 7, daylight: true },
    window: { kind: 'emissive', color: '#f4fbff', luminance: 7, textures: textures.windowPanes, daylight: true },
    troffer: { kind: 'emissive', color: '#fff4dc', luminance: 9, textures: textures.diffuser },
    trofferDead: { kind: 'emissive', color: '#a7a59c', luminance: 0.25, textures: textures.diffuser },
    tube: glow('#eefcff', 10),
    globe: glow('#fff0d6', 8),
    bulbWarm: glow('#ffd59a', 7),
    sodium: glow('#ffa64d', 7),
    screenGlow: glow('#5a8cff', 1.4),
    neonPink: glow('#ff2fa8', 7),
    neonCyan: glow('#27e2ff', 7),
    neonAmber: glow('#ffb030', 7),
    neonRed: glow('#ff2a2a', 7),
    neonGreen: glow('#36ff7a', 6),
    neonViolet: glow('#9b4bff', 7),
    neonWhite: glow('#f2f6ff', 6),
    signalRed: glow('#ff1c12', 6),
    signalAmber: glow('#ffa000', 6),
    signalGreen: glow('#19ff8c', 6),
    signalBlue: glow('#2f6bff', 6),
    glass: { kind: 'glass', color: '#cfe4e2', opacity: 0.18 },
    bottle: { kind: 'glass', color: '#7fb6e6', opacity: 0.45 },
    sunShaft: { kind: 'volume', color: '#fff3dc', intensity: 0.2, daylight: true },
    lampCone: { kind: 'volume', color: '#ffbf7a', intensity: 0.22 },
    coolCone: { kind: 'volume', color: '#bfe2ff', intensity: 0.18 },
    /** Ventilation fans with a lamp behind them, and the haze their light crosses. */
    fanFaceWarm: { kind: 'emissive', color: '#ffcf96', luminance: 5, fan: true },
    fanFaceCold: { kind: 'emissive', color: '#d6ecff', luminance: 5, fan: true },
    fanBeamWarm: { kind: 'volume', color: '#ffc58a', intensity: 0.12 },
    fanBeamCold: { kind: 'volume', color: '#cfe6ff', intensity: 0.1 },
    neonHaze: { kind: 'volume', color: '#ff4fc0', intensity: 0.16 },
} as const satisfies Record<string, MaterialSpec>;
