import { subtractRects } from '../shared/rect';
import { sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { buildEdgeWall } from './walls';

/** Floor and ceiling, minus the holes elements cut into them, and the chunk's four edge walls. */
export const buildShell = (context: ChunkContext): void => {
    const { size, ceilingHeight, mesh } = context;
    const { floor, ceiling } = context.info.zone.materials;
    const area = { x0: 0, z0: 0, x1: size, z1: size };
    for (const rect of subtractRects(area, context.floorHoles)) mesh.level(floor, rect, 0);
    for (const rect of subtractRects(area, context.ceilingHoles)) mesh.level(ceiling, rect, ceilingHeight, 'down');
    for (const side of sides) buildEdgeWall(context, side);
};
