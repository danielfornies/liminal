import type { MaterialSpec } from '../materialSpec';
import { plain } from './helpers';

/**
 * What nature turns into where the dream has got at it (see `design/overgrowth.ts`): mould and lichen in
 * colours no wood grows, flowers of many kinds on one stem, crystal where bark was, and the pale grey-green
 * of a body grown out of a trunk.
 */
export const overgrowthMaterials = {
    /** Crystal grown where wood was: pale, clear-looking, an oily rainbow running over it. */
    shimmerCrystal: {
        ...plain('#dfe6ec', 0.12),
        translucency: { color: '#d6e8ff', wrap: 0.6 },
        iridescence: { amount: 1, thickness: [180, 620] },
    },
    /** Rings of mould and lichen in colours of their own, soft and a little wet. */
    lichenRose: { ...plain('#d8487a', 0.55), iridescence: { amount: 0.5, thickness: [240, 520] } },
    lichenCoral: plain('#e5793a', 0.6),
    lichenSaffron: plain('#e0bd3b', 0.6),
    lichenTeal: { ...plain('#2aa596', 0.5), iridescence: { amount: 0.6, thickness: [300, 700] } },
    lichenViolet: plain('#7b4cc4', 0.55),
    lichenBone: plain('#e6dfcb', 0.7),
    /** The grey-green of moss grown into the shape of a body. */
    lichenGrey: { ...plain('#8d9a84', 0.9), translucency: { color: '#a7b98a', wrap: 0.3 } },
    /** Petals of flowers of no one kind: soft, light coming through them. */
    petalPale: { ...plain('#f1e6f2', 0.6), translucency: { color: '#ffd9ef', wrap: 0.5 }, sway: 0.04 },
    petalBlue: { ...plain('#5a7be0', 0.55), translucency: { color: '#a6c0ff', wrap: 0.4 }, sway: 0.04 },
} as const satisfies Record<string, MaterialSpec>;
