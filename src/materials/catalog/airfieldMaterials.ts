import type { MaterialSpec } from '../materialSpec';
import { glow, plain } from './helpers';

/** What an airport is built of, and the airliner on its apron, washed and a little dull, as one is that has flown every day for years. */
export const airfieldMaterials = {
    /** What its halls are built of: pale boards, white steel, and seats of black hide or of rust. */
    terminalBoard: plain('#c3a878', 0.62),
    terminalSteel: { ...plain('#d9dcdc', 0.4), clearcoat: { amount: 0.25, roughness: 0.35 } },
    /** The belts of the line before a desk, and the trays it all went through in. */
    queueBelt: plain('#2f4a63', 0.8),
    screeningTray: plain('#8b9094', 0.5),
    gateSeat: { ...plain('#1b1c1f', 0.46), clearcoat: { amount: 0.25, roughness: 0.4 } },
    gateSeatRust: { ...plain('#7a3a20', 0.6), clearcoat: { amount: 0.1, roughness: 0.5 } },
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
    cabinCeiling: plain('#dcdad2', 0.6),
    /** The moulded parts: the shells of the seats, the frames of the windows. */
    cabinShell: plain('#b9b8b2', 0.45),
    cabinTable: plain('#cfcbc0', 0.4),
    cabinHeadrest: { ...plain('#8a7f6c', 0.5), clearcoat: { amount: 0.15, roughness: 0.5 } },
    /** The strip of light along the tops of the lockers. */
    cabinGlow: glow('#ffe9cf', 1.1),
    /** What is let into the floor to lead the way out in the dark. */
    aisleStrip: glow('#c9ffd2', 0.9),
    cabinTrim: plain('#a8a497', 0.55),
    cabinSeat: { ...plain('#1d2f3a', 0.48), clearcoat: { amount: 0.2, roughness: 0.45 } },
    cabinCarpet: plain('#272d36', 0.97),
    cabinCurtain: plain('#3c565d', 0.95),
} as const satisfies Record<string, MaterialSpec>;
