import type { ChunkInfo } from '../types/chunk';
import { sides } from '../types/world';
import type { ChunkContext } from './ChunkContext';
import { buildWalkGraph, flood, isEntered, openingGroups } from './walkGraph';

/** How many times a room's stairs are laid again round what it is built of, before it gives that up for them. */
export const climbsBeforeGivingUp = 6;
/** How many times they are laid again in all, before the room is left as it first was. */
const mostClimbs = 12;

/** Whether any doorway of the room stands above its floor. */
const climbs = ({ edges }: ChunkInfo): boolean =>
    sides.some((side) => edges[side].shape.kind !== 'wall' && edges[side].level > 0.05);

/** Whether every opening of a built room can be reached from every other on foot. */
const isJoinedUp = (context: ChunkContext): boolean => {
    const graph = buildWalkGraph(context);
    return openingGroups(context, graph).every(([first, ...others]) => {
        if (!first) return true;

        const reached = flood(graph, first.cells);
        return others.every((opening) => isEntered(graph, reached, opening.cells));
    });
};

/**
 * Lays a room out with `lay`, and where its stairs, or the lanes of a warren, leave a doorway cut off, lays it out again with one
 * gallery to them all (see `elements/wallGallery.ts`), told how many times that has failed. So nobody who comes in by one
 * doorway is ever kept from the others, whatever heights they stand at.
 */
export const joinedUp = (info: ChunkInfo, lay: (climbsFailed: number) => ChunkContext): ChunkContext => {
    const first = lay(0);
    if ((!climbs(info) && !first.isWarren) || isJoinedUp(first)) return first;

    for (let failed = 1; failed <= mostClimbs; failed++) {
        const context = lay(failed);
        if (isJoinedUp(context)) return context;
    }
    return first;
};
