import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { worldConfig } from '../worldConfig';
import { againstRoomWall, interiorWallHalfThickness, isSolidAt, turnsToward } from './recipes';

/**
 * Takes `rect` of floor unless a stairwell, a doorway's approach or something already there is on it. With `ignoreCorners`
 * it may stand in a corner of the room, which then stays square: for what is set out in lines from wall to wall.
 */
export const claimClear = (
    context: ChunkContext,
    rect: Rect,
    borderMargin?: number,
    { ignoreCorners }: { ignoreCorners?: boolean } = {},
): boolean => context.clearOfStairs(rect) && context.placement.claim(rect, { borderMargin, ignoreCorners });

/**
 * Where something fixed to the chunk's edge wall at `side` goes, `along` it: its back on the wall, facing
 * into the room. Takes the stretch of wall `width` wide over `heights`, and returns nothing where that
 * stretch is an opening, a window or already hung.
 */
export const hangOnWall = (
    context: ChunkContext,
    side: Side,
    along: number,
    width: number,
    heights: Vec2,
): PropPlacement | undefined => {
    if (!isSolidAt(context, side, along, width / 2 + 0.2)) return undefined;
    if (!context.mountOnWall(side, [along - width / 2, along + width / 2], heights)) return undefined;

    const [x, , z] = wallFacePoint(side, along, 0);
    const [nx, , nz] = wallFaceNormal(side);
    return { position: [x, z], turns: turnsToward([nx, nz]) };
};

/** Where something fixed to the wall of `room` at `side` goes, `offset` along it: its back on the wall's face, facing into the room. */
export const roomWallFace = (context: ChunkContext, room: Rect, side: Side, offset = 0): PropPlacement => {
    const { size } = context;
    const atBorder = { n: room.z0 <= 0.01, s: room.z1 >= size - 0.01, w: room.x0 <= 0.01, e: room.x1 >= size - 0.01 }[
        side
    ];
    return againstRoomWall(room, side, atBorder ? worldConfig.wallHalfThickness : interiorWallHalfThickness, offset);
};
