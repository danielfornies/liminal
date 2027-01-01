import { windowsThrough } from '../design/homeWindows';
import { worldConfig } from '../design/worldConfig';
import { recordOf } from '../shared/objects';
import type { ChunkWall, ChunkWalls } from '../types/chunk';
import { type Side, sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf } from './edgeFrame';
import { edgeWallHeight, isAloftEdge, isSeafrontEdge } from './walls';

/** How far past an opening's own span it is taken to be seen through: its jambs round over and its casing leans. */
const jambReach = 0.6;

/** Whether nothing solid is sure to stand along all of `side`: it lies open, or the room stands something of its own there. */
const isLoose = (context: ChunkContext, side: Side): boolean =>
    context.cragged.has(side) ||
    context.hollowThrough.has(side) ||
    context.builtOver.has(side) ||
    context.bordered(side) ||
    isAloftEdge(context, side) ||
    isSeafrontEdge(context, side);

const chunkWallOf = (context: ChunkContext, side: Side): ChunkWall => {
    const { elevation, edges } = context.info;
    if (isLoose(context, side)) return { top: elevation, gap: [0, context.size] };

    const top = elevation + edgeWallHeight(context, side);
    const way = openSpanOf(edges[side].shape);
    const spans = [...(way ? [way] : []), ...windowsThrough(context.info, side).map(({ span }) => span)];
    if (!spans.length) return { top };

    const open = [Math.min(...spans.map(([start]) => start)), Math.max(...spans.map(([, end]) => end))];

    return { top, gap: [Math.max(0, open[0] - jambReach), Math.min(worldConfig.chunkSize, open[1] + jambReach)] };
};

/** What the chunk's walls let the eye past, for `world/sightLines.ts`. */
export const chunkWallsOf = (context: ChunkContext): ChunkWalls => ({
    ...recordOf(sides, (side) => chunkWallOf(context, side)),
    ...(context.isOutdoor
        ? {}
        : {
              roof: {
                  height: context.info.elevation + context.ceilingHeight,
                  pierced: context.ceilingHoles.length > 0,
              },
          }),
});
