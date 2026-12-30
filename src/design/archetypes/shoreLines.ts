import type { ChunkContext } from '../../construction/ChunkContext';
import { outFrom } from '../../construction/terrain';
import type { Vec2 } from '../../types/geometry';

/**
 * Lines that keep one distance from the water all along a shore, for whatever is built along them: the edges of the
 * coast road, the railing at the top of a cliff.
 */

/** Where such a line crosses a cell of the room, from one end to the other. */
export type Run = { from: Vec2; to: Vec2 };

/** Metres to a side of the cells a line is looked for in. */
const cell = 1;

/**
 * The line `wanted` metres out from the waterline, below 0 on the land, as it runs through the room: a piece to a cell,
 * each ending where the next begins, and meeting the neighbours' at the border. `measure` may tell how far out a point lies
 * by something other than the water.
 */
export const shoreLine = (
    { size, terrain }: ChunkContext,
    wanted: number,
    measure: (at: Vec2) => number | undefined = (at) => outFrom(terrain, at),
): Run[] => {
    const count = Math.round(size / cell);
    const nodes = Array.from({ length: (count + 1) ** 2 }, (_, index) => {
        const at: Vec2 = [(index % (count + 1)) * cell, Math.floor(index / (count + 1)) * cell];
        return { at, over: (measure(at) ?? Number.NEGATIVE_INFINITY) - wanted };
    });
    const runs: Run[] = [];
    for (let row = 0; row < count; row++)
        for (let column = 0; column < count; column++) {
            const first = row * (count + 1) + column;
            const corners = [first, first + 1, first + count + 2, first + count + 1].map((index) => nodes[index]);
            const crossed = corners.flatMap((corner, index): Vec2[] => {
                const next = corners[(index + 1) % 4];
                if (corner.over < 0 === next.over < 0 || !Number.isFinite(corner.over + next.over)) return [];

                const t = corner.over / (corner.over - next.over);
                return [
                    [corner.at[0] + (next.at[0] - corner.at[0]) * t, corner.at[1] + (next.at[1] - corner.at[1]) * t],
                ];
            });
            if (crossed.length === 2) runs.push({ from: crossed[0], to: crossed[1] });
        }
    return runs;
};

export const middleOfRun = ({ from, to }: Run): Vec2 => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];

/** The run of a line nearest the middle of the room, if one lies clear of its edges. */
export const middleRun = ({ size }: ChunkContext, runs: readonly Run[]): Run | undefined => {
    const off = (run: Run) => Math.hypot(...middleOfRun(run).map((at) => at - size / 2));
    const clear = runs.filter((run) => middleOfRun(run).every((at) => at > 2.6 && at < size - 2.6));
    return clear.reduce<Run | undefined>((best, run) => (!best || off(run) < off(best) ? run : best), undefined);
};

/** The way out to sea from a point of the room, as a heading about the vertical that faces it. */
export const headingOut = ({ terrain }: ChunkContext, [x, z]: Vec2): number => {
    const out = (at: Vec2) => outFrom(terrain, at) ?? 0;
    return Math.atan2(out([x + 1, z]) - out([x - 1, z]), out([x, z + 1]) - out([x, z - 1]));
};
