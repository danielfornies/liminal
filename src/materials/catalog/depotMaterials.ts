import type { MaterialSpec } from '../materialSpec';
import { glow, plain } from './helpers';

/** What the trains of the metro are made of, and the depot they are left in. */
export const depotMaterials = {
    /** The white panels along the walls of a station built lately. */
    stationPanel: { ...plain('#d8dddf', 0.3), clearcoat: { amount: 0.5, roughness: 0.2 } },
    trainMetal: plain('#a3a6a6', 0.4, 0.55),
    trainRoof: plain('#5f6261', 0.75, 0.2),
    trainRed: { ...plain('#7d1f1b', 0.42), clearcoat: { amount: 0.35, roughness: 0.35 } },
    trainLining: plain('#c9c4b2', 0.55),
    trainFloor: plain('#4b4740', 0.88),
    trainSeat: plain('#3a4a3c', 0.95),
    trainGlass: { kind: 'glass', color: '#9db0ad', opacity: 0.2 },
    /** Splinters of it on a floor. */
    shatteredGlass: { ...plain('#b7cdc7', 0.12), clearcoat: { amount: 1, roughness: 0.05 } },
    /** What comes off a building and lies about in it (`construction/props/ruin.ts`). */
    looseSheet: plain('#cfc9b8', 0.92),
    looseSheetFoxed: plain('#a8987a', 0.95),
    fallenLeaf: plain('#5f3f20', 0.9),
    fallenLeafPale: plain('#8a6c3a', 0.9),
    fallenPlaster: plain('#b9b3a5', 0.97),
    /** The edge of a pane where it has broken, and the cracks in one that has not yet. */
    glassEdge: plain('#9fb4ad', 0.3),
    /** The same metal and the same red after years of brake dust and damp. */
    trainMetalWorn: plain('#77736b', 0.72, 0.15),
    trainRedWorn: plain('#58241d', 0.8),
    trainLiningWorn: plain('#8f8a78', 0.8),
    trainLens: plain('#c8ccca', 0.08, 0.2),
    trainTail: plain('#4a0c0a', 0.15),
    /** The strip along the ceiling of a car nobody has switched off. */
    trainStrip: glow('#fff3dc', 2.4),
    /** The whole face of a hoarding with light behind it and nothing printed on it. */
    hoardingLight: glow('#f1f5ff', 1.15),
} as const satisfies Record<string, MaterialSpec>;
