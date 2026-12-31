import { middleOfSpan } from '../../shared/math';
import { plus } from '../../shared/vectors';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFacePoint } from '../edgeFrame';

/** How much of the way on must run along what points, as a cosine: square to it, an arrow would mislead. */
const leastAlong = 0.5;

/** The middle of the opening the way on to the exit leaves the room by, in chunk coordinates, if one does. */
const wayOnOf = ({ onward, edges }: ChunkInfo): Vec2 | undefined => {
    const span = onward && openSpanOf(edges[onward].shape);
    if (!onward || !span) return undefined;

    const [x, , z] = wallFacePoint(onward, middleOfSpan(span), 0);
    return [x, z];
};

/**
 * Which way an arrow at `at` along `heading`, both in the current frame, must point to lead on towards the
 * exit: ahead (`1`) or back (`-1`). None where the way on is not known or lies off to the side: then **draw no
 * arrow**, since a player follows one.
 */
export const wayAlong = (context: ChunkContext, at: Vec3, heading: Vec3): 1 | -1 | undefined => {
    const goal = wayOnOf(context.info);
    if (!goal) return undefined;

    const [x, , z] = context.mesh.toChunk(at);
    const [tx, , tz] = context.mesh.toChunk(plus(at, heading));
    const [dx, dz] = [tx - x, tz - z];
    const [gx, gz] = [goal[0] - x, goal[1] - z];
    const cosine = (dx * gx + dz * gz) / (Math.hypot(dx, dz) * Math.hypot(gx, gz) || 1);
    return Math.abs(cosine) < leastAlong ? undefined : cosine > 0 ? 1 : -1;
};
