import type { MaterialSpec } from '../materialSpec';
import { glow, plain } from './helpers';

/** What the trains of the metro are made of, and the depot they are left in. */
export const depotMaterials = {
    trainMetal: plain('#a3a6a6', 0.4, 0.55),
    trainRoof: plain('#5f6261', 0.75, 0.2),
    trainRed: { ...plain('#7d1f1b', 0.42), clearcoat: { amount: 0.35, roughness: 0.35 } },
    trainLining: plain('#c9c4b2', 0.55),
    trainFloor: plain('#4b4740', 0.88),
    trainSeat: plain('#3a4a3c', 0.95),
    trainGlass: { kind: 'glass', color: '#9db0ad', opacity: 0.2 },
    trainLens: plain('#c8ccca', 0.08, 0.2),
    trainTail: plain('#4a0c0a', 0.15),
    /** The strip along the ceiling of a car nobody has switched off. */
    trainStrip: glow('#fff3dc', 2.4),
} as const satisfies Record<string, MaterialSpec>;
