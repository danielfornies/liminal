import { AdditiveBlending, DoubleSide } from 'three';

/**
 * How light hanging in the air is drawn: a beam, a flame, a sign, added to whatever lies behind it and seen from both
 * sides. Light adds up the same in any order, so both sides are drawn at once, where three.js would draw every
 * see-through thing twice, back and then front, with shaders of its own for each.
 */
export const addedLight = {
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    forceSinglePass: true,
    fog: false,
} as const;
