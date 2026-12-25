import { worldConfig } from '../../design/worldConfig';

export const atmosphereMapConfig = {
    /** One texel per metre, so walls between unlike places stay sharp. */
    texelMeters: 1,
    /** Chunks covered either side of the player's: past the far plane. */
    radiusChunks: 8,
    /** Haze thins above head height by this fraction per metre, so the sky shows overhead. */
    hazeFalloffPerMeter: 1 / 22,
    /** Fine texels averaged into each texel of the sky's map: walls far out never draw lines across the sky. */
    skyTexelsPerCell: 8,
    /** Passes of a [1 2 1] blur over the sky's map, softening its cells into gradients. */
    skyBlurPasses: 3,
} as const;

/** Texels a side of the map of the air. */
export const atmosphereTexels = Math.round(
    ((atmosphereMapConfig.radiusChunks * 2 + 1) * worldConfig.chunkSize) / atmosphereMapConfig.texelMeters,
);
