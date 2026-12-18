import { type MaterialSpec, recipe } from '../materialSpec';
import { gravelTexture } from '../textures/groundTextures';
import { plankTexture } from '../textures/patternTextures';
import { hex, plain } from './helpers';

const textures = {
    fairGround: recipe(() => gravelTexture({ seed: 131, color: hex('#6b5f4e') })),
    fairFence: recipe(() => plankTexture({ seed: 132, color: hex('#6a5a46'), boards: 5, gap: 0.05, contrast: 0.35 })),
};

/** An abandoned fairground: trampled earth, board hoardings, and paint gone chalky in the weather. */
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
} as const satisfies Record<string, MaterialSpec>;
