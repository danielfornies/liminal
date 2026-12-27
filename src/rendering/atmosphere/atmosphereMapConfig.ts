import { worldConfig } from '../../design/worldConfig';

export const atmosphereMapConfig = {
    /** One texel per metre, so walls between unlike places stay sharp. */
    texelMeters: 1,
    /** Chunks covered either side of the player's. What stands further off is seen in the air of the last of them. */
    radiusChunks: 8,
    /** Haze thins above head height by this fraction per metre, so the sky shows overhead. */
    hazeFalloffPerMeter: 1 / 22,
    /** Fine texels averaged into each texel of the sky's map: walls far out never draw lines across the sky. */
    skyTexelsPerCell: 8,
    /**
     * How far one place's sky runs into the next, in metres: the spread of the bell curve its colours are softened over, so
     * that no two meet in an edge overhead, and that of whatever else the sky's map holds.
     */
    skyBlend: { colour: 30, rest: 10 },
} as const;

/** Texels a side of the map of the air. */
export const atmosphereTexels = Math.round(
    ((atmosphereMapConfig.radiusChunks * 2 + 1) * worldConfig.chunkSize) / atmosphereMapConfig.texelMeters,
);
