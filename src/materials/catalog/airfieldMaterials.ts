import type { MaterialSpec } from '../materialSpec';
import { glow, plain } from './helpers';

/** What an airliner is made of, washed and a little dull, as one is that has flown every day for years. */
export const airfieldMaterials = {
    airframeWhite: { ...plain('#dfe2e4', 0.34), clearcoat: { amount: 0.5, roughness: 0.22 } },
    airframeGrey: { ...plain('#9da3a8', 0.42), clearcoat: { amount: 0.3, roughness: 0.3 } },
    /** The one colour it has, on its fin. */
    airframeFin: { ...plain('#1f4a55', 0.34), clearcoat: { amount: 0.5, roughness: 0.22 } },
    /** The front edges and the hot ends, which are never painted. */
    airframeBare: plain('#b4b7ba', 0.26, 0.9),
    airframeBlade: plain('#5d6165', 0.34, 0.8),
    airframeSeam: plain('#6b7176', 0.6),
    airframePane: plain('#07090c', 0.05),
    airframeBlind: plain('#c9c6bd', 0.7),
    /** Its cabin, its lights turned down to where somebody could sleep. */
    cabinWindow: glow('#ffe3b8', 1.5),
    cabinStrip: glow('#ffe9cf', 3),
    /** The ribbed rubber along the floor of a skybridge. */
    bridgeFloor: plain('#33363a', 0.88),
    cabinLining: plain('#d3cfc4', 0.62),
    cabinTrim: plain('#a8a497', 0.55),
    cabinSeat: plain('#26424b', 0.9),
    cabinCarpet: plain('#272d36', 0.97),
    cabinCurtain: plain('#3c565d', 0.95),
} as const satisfies Record<string, MaterialSpec>;
