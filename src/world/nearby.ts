import type { BuiltChunk } from '../construction/buildChunk';
import { worldConfig } from '../design/worldConfig';
import type { Vec2 } from '../types/geometry';

/**
 * Shows what `chunks` draw only from near by (`MeshBatcher.within`) where the chunk's nearest point to `position` is
 * near enough. None of it throws a shadow, so its coming and going asks for no shadow to be drawn again.
 */
export const showNearby = (chunks: Iterable<Pick<BuiltChunk, 'group' | 'nearby'>>, [x, z]: Vec2): void => {
    const { chunkSize } = worldConfig;
    for (const { group, nearby } of chunks) {
        if (!nearby.length) continue;

        const { x: x0, z: z0 } = group.position;
        const away = Math.hypot(Math.max(x0 - x, 0, x - x0 - chunkSize), Math.max(z0 - z, 0, z - z0 - chunkSize));
        for (const { mesh, within } of nearby) mesh.visible = away < within;
    }
};
