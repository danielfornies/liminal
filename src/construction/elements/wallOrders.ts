import { type Side, sides } from '../../types/world';
import type { WallOrder } from '../../types/zones';
import type { ChunkContext } from '../ChunkContext';
import { bySide, type CornerPlan, crispProfile, obstructedRanges, sweepRound } from '../perimeter';
import { isHall, planCorners, type WallHead, wallHeadOf } from '../softening';
import { edgeDoorway } from '../walls';
import { casingExtent } from './casings';
import { concreteOrders } from './concreteOrders';
import { drawBays } from './facades';
import { grandOrders } from './grandOrders';
import { heightsOf, mouldingsOf } from './mouldings';
import { type OrderBays, OrderSite } from './orderSite';
import { vaultOrders } from './vaultOrders';

const orderBays = { ...grandOrders, ...concreteOrders, ...vaultOrders } satisfies Record<WallOrder, OrderBays>;

/**
 * Raises the bays of the room's order along its walls, if it is a hall whose zone has one: pilasters,
 * fins, buttresses, piers, niches and blind arches. Call it once the room is built and before it is
 * dressed, so that whatever is hung on the walls goes between them.
 */
export const raiseWallOrder = (context: ChunkContext): void => {
    const order = context.info.zone.form?.order;
    if (!order || !isHall(context)) return;

    const corners = planCorners(context);
    const head = wallHeadOf(context);
    for (const side of sides)
        if (context.info.edges[side].shape.kind !== 'open')
            drawBays(new OrderSite(context, side, corners, head), orderBays[order]);
};

/**
 * Runs the mouldings of the zone's order round the room's walls, following the corners and stopping short
 * of openings, of whatever hangs on the walls and of structure standing close: skirtings, rails, string
 * courses and cornices. Call it once the shell is up.
 */
export const runWallMouldings = (context: ChunkContext, corners: CornerPlan, head: WallHead): void => {
    // A moulding stops against a door's casing.
    const pad = (side: Side) => {
        const doorway = edgeDoorway(context, side);
        return (doorway ? casingExtent(context, doorway).reach : 0) + 0.04;
    };
    for (const { outline, material } of mouldingsOf(context, head.springing)) {
        const heights = heightsOf(outline);
        const depth = Math.max(...outline.map(([out]) => out)) + 0.05;
        const blocked = bySide((side) => obstructedRanges(context, side, depth, heights, pad(side)));
        sweepRound(context, corners, blocked, material, crispProfile(outline));
    }
};
