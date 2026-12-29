import type { BuiltChunk } from '../construction/buildChunk';
import { worldConfig } from '../design/worldConfig';
import type { Vec2 } from '../types/geometry';

/**
 * How many metres off a chunk's leaves begin to throw their shadows as it comes near, and stop as it goes. The two lie apart,
 * or a player pacing between them would have the shadows drawn again at every turn.
 */
export const leafShadowReach = { from: 24, until: 28 } as const;

/** How many metres the nearest point of a chunk lies from `position`. */
const metersTo = ({ group }: Pick<BuiltChunk, 'group'>, [x, z]: Vec2): number => {
    const { chunkSize } = worldConfig;
    const { x: x0, z: z0 } = group.position;
    return Math.hypot(Math.max(x0 - x, 0, x - x0 - chunkSize), Math.max(z0 - z, 0, z - z0 - chunkSize));
};

/**
 * Shows what `chunks` draw only from near by or from far off (`SeenAt` in `MeshBatcher.ts`), going by how far the chunk's
 * nearest point is from `position`. Its coming and going changes no shadow, so none is drawn again for it.
 */
export const showNearby = (chunks: Iterable<Pick<BuiltChunk, 'group' | 'nearby'>>, position: Vec2): void => {
    for (const chunk of chunks) {
        if (!chunk.nearby.length) continue;

        const away = metersTo(chunk, position);
        for (const { mesh, seen } of chunk.nearby) mesh.visible = away < seen.metres === (seen.kind === 'within');
    }
};

/**
 * Lets the leaves of `chunks` throw their shadows only within {@link leafShadowReach} of `position`: thousands of cards with
 * holes in them, which cost the sun's shadows more than all else there. Returns whether any began or stopped.
 */
export const shadeNearby = (chunks: Iterable<Pick<BuiltChunk, 'group' | 'nearCasters'>>, position: Vec2): boolean => {
    let hasChanged = false;
    for (const chunk of chunks) {
        if (!chunk.nearCasters.length) continue;

        const away = metersTo(chunk, position);
        for (const mesh of chunk.nearCasters) {
            const casts = away < (mesh.castShadow ? leafShadowReach.until : leafShadowReach.from);
            hasChanged ||= casts !== mesh.castShadow;
            mesh.castShadow = casts;
        }
    }
    return hasChanged;
};
