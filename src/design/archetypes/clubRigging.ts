import type { ChunkContext } from '../../construction/ChunkContext';
import { addDjBooth, addTruss } from '../../construction/props/clubProps';
import { groundDistance } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import type { Rect, Vec3 } from '../../types/geometry';
import { raisedCeiling } from './levels';
import type { AxisFrame, Trail } from './recipes';

// What the club's halls share: how high they rise, what hangs from their roofs, their DJ and the way through the crowd.

/** Raises the hall to one of `heights`, or higher where a raised opening asks for it, and returns it. */
export const raiseHall = (context: ChunkContext, heights: readonly number[]): number => {
    const height = Math.max(context.random.pick(heights), raisedCeiling(context, 4));
    context.raiseCeiling(height);
    return height;
};

/** Rigging hangs from the ceiling of a hall this far below it, to the truss's middle. */
export const rigDrop = 1.9;

/** A truss between two points of a hall, hung from the ceiling on thin cables every few metres. */
export const hangTruss = (context: ChunkContext, from: Vec3, to: Vec3): void => {
    addTruss(context, from, to);
    const length = groundDistance(from, to);
    const hangers = Math.max(2, Math.round(length / 4));
    for (let hanger = 0; hanger < hangers; hanger++) {
        const t = (hanger + 0.5) / hangers;
        const [x, z] = [lerp(from[0], to[0], t), lerp(from[2], to[2], t)];
        context.mesh.tube('clubTruss', [x, from[1] + 0.15, z], [x, context.ceilingHeight, z], 0.012, 4);
    }
};

/** Points of a hall's frame as chunk positions at `height`. */
export const atHeight = (frame: AxisFrame, along: number, across: number, height: number): Vec3 => {
    const [x, z] = frame.point(along, across);
    return [x, height, z];
};

/** A DJ's table backed against the far end of the hall, facing down it, where there is room. */
export const boothAtEnd = (context: ChunkContext, frame: AxisFrame, elevation?: number): void => {
    const { size } = context;
    const rect = frame.rect([size - 4.4, size - 2.2], [5.6, 10.4]);
    if (!context.clearOfStairs(rect) || !context.placement.claim(rect)) return;

    addDjBooth(context, {
        position: frame.point(size - 3.2, size / 2),
        turns: frame.facingAlong(-1),
        ...(elevation === undefined ? {} : { elevation }),
    });
};

/**
 * A lane down the length of `floor`, `off` metres to one side of its middle, for a crowd to press up to: the short
 * way to the stage.
 */
export const laneAcross = (frame: AxisFrame, floor: Rect, off = 0): Trail[] => {
    const [from, to, across] =
        frame.axis === 'x'
            ? [floor.x0, floor.x1, (floor.z0 + floor.z1) / 2]
            : [floor.z0, floor.z1, (floor.x0 + floor.x1) / 2];
    const steps = Math.ceil((to - from) / 0.4);
    const points = Array.from({ length: steps + 1 }, (_, step) => {
        const along = from + ((to - from) * step) / steps;
        return frame.point(along, across + off + Math.sin((along / 16) * Math.PI * 3) * 0.6);
    });
    return [{ side: frame.startSide, points }];
};
