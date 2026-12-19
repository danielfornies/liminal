import type { ChunkContext } from '../../construction/ChunkContext';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { AxisFrame } from './recipes';

/**
 * A free spot with `radius` clear round it, away from the chunk's border, or nothing: it is claimed.
 * `margin` keeps it that far from the edges.
 */
export const freeSpot = (context: ChunkContext, radius: number, margin = 3): Vec2 | null => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 10; attempt++) {
        const position: Vec2 = [random.range(margin, size - margin), random.range(margin, size - margin)];
        if (context.placement.claim(rectAround(position, radius))) return position;
    }
    return null;
};

/**
 * A worn lane of gravel straight across the chunk at `across` along `frame`, kept clear of anything placed
 * later, with its ground levelled.
 */
export const gravelLane = (context: ChunkContext, frame: AxisFrame, across: number, halfWidth = 0.7): void => {
    const { size } = context;
    const lane = frame.rect([0, size], [across - halfWidth, across + halfWidth]);
    context.flatten(lane);
    context.mesh.level('gravel', frame.rect([1.6, size - 1.6], [across - halfWidth, across + halfWidth]), 0.012);
    context.placement.reserve({ x0: lane.x0 - 0.3, z0: lane.z0 - 0.3, x1: lane.x1 + 0.3, z1: lane.z1 + 0.3 });
};
