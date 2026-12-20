import { worldConfig } from '../../design/worldConfig';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { edgeAxis } from '../edgeFrame';

/** The plan grid's cell, in metres. Every wall of a plan stands on a line between cells. */
export const planCell = 0.5;
/** Cells along each side of the chunk. */
export const planCells = Math.round(worldConfig.chunkSize / planCell);

/** What fills a cell. Rooms are numbered from 1. */
export const spaces = {
    corridor: 0,
    free: -1,
    /** Walled-up leftovers nobody can enter. */
    sealed: -2,
    /** Beyond the chunk's border. */
    outside: -3,
    /** An open court seen through glass, entered by nobody. */
    lightwell: -4,
    /**
     * A stair solid to the floor, walked onto only at its foot. Once laid it stays: no corridor runs through
     * it, and only a room is walled off from it.
     */
    stair: -5,
} as const;

/** Cells `[i0, i1) × [j0, j1)`: `i` counts along x, `j` along z. */
export type CellRect = { i0: number; j0: number; i1: number; j1: number };

export const cellsToRect = ({ i0, j0, i1, j1 }: CellRect): Rect => ({
    x0: i0 * planCell,
    z0: j0 * planCell,
    x1: i1 * planCell,
    z1: j1 * planCell,
});

/** Width (along x) and depth (along z), in cells. */
export const cellSize = ({ i0, j0, i1, j1 }: CellRect): Vec2 => [i1 - i0, j1 - j0];

/** The span of `rect` along `side`, in cells. */
export const sideSpan = (rect: CellRect, side: Side): Vec2 =>
    edgeAxis(side) === 'x' ? [rect.i0, rect.i1] : [rect.j0, rect.j1];

/** The space of the cell just across `side` of `rect`, at `along` cells along that side. */
export const cellBeyond = (grid: PlanGrid, rect: CellRect, side: Side, along: number): number => {
    switch (side) {
        case 'n':
            return grid.at(along, rect.j0 - 1);
        case 's':
            return grid.at(along, rect.j1);
        case 'w':
            return grid.at(rect.i0 - 1, along);
        case 'e':
            return grid.at(rect.i1, along);
    }
};

type ScoredRect = { rect: CellRect; score: number };

/**
 * The best rect whose bottom row is `row`, given each column's run of free cells ending there, if it
 * beats `best`. Rects narrower than `minimum` either way score far lower.
 */
const largestUnderHistogram = (
    heights: Int32Array,
    row: number,
    minimum: number,
    previous: ScoredRect | undefined,
): ScoredRect | undefined => {
    let best = previous;
    const stack: number[] = [];
    for (let i = 0; i <= heights.length; i++) {
        const height = i < heights.length ? heights[i] : 0;
        while (stack.length && heights[stack[stack.length - 1]] >= height) {
            const tall = heights[stack.pop() as number];
            const left = stack.length ? stack[stack.length - 1] + 1 : 0;
            const wide = i - left;
            if (tall === 0 || wide === 0) continue;
            const score = tall * wide * (Math.min(tall, wide) >= minimum ? 1 : 0.05);
            if (!best || score > best.score)
                best = { rect: { i0: left, i1: i, j0: row - tall + 1, j1: row + 1 }, score };
        }
        stack.push(i);
    }
    return best;
};

/** Which space every cell of the chunk belongs to. */
export class PlanGrid {
    readonly cells = new Int16Array(planCells * planCells).fill(spaces.free);

    at(i: number, j: number): number {
        if (i < 0 || j < 0 || i >= planCells || j >= planCells) return spaces.outside;
        return this.cells[j * planCells + i];
    }

    set(i: number, j: number, space: number): void {
        if (i < 0 || j < 0 || i >= planCells || j >= planCells) return;
        if (this.cells[j * planCells + i] === spaces.stair) return;
        this.cells[j * planCells + i] = space;
    }

    fill(rect: CellRect, space: number): void {
        for (let j = Math.max(0, rect.j0); j < Math.min(planCells, rect.j1); j++) {
            for (let i = Math.max(0, rect.i0); i < Math.min(planCells, rect.i1); i++) this.set(i, j, space);
        }
    }

    /** The space at a chunk-local point. */
    spaceAt([x, z]: Vec2): number {
        return this.at(Math.floor(x / planCell), Math.floor(z / planCell));
    }

    /**
     * The largest rect of free cells, favouring ones at least `minimum` cells across both ways, so a room
     * comes before the sliver beside it. Undefined once nothing is free.
     */
    largestFree(minimum: number): CellRect | undefined {
        const heights = new Int32Array(planCells);
        let best: ScoredRect | undefined;
        for (let j = 0; j < planCells; j++) {
            for (let i = 0; i < planCells; i++) heights[i] = this.at(i, j) === spaces.free ? heights[i] + 1 : 0;
            best = largestUnderHistogram(heights, j, minimum, best);
        }
        return best?.rect;
    }

    /** Groups of corridor cells joined side to side, largest first. */
    corridorComponents(): number[][] {
        const seen = new Uint8Array(planCells * planCells);
        const groups: number[][] = [];
        for (let start = 0; start < seen.length; start++) {
            if (seen[start] || this.cells[start] !== spaces.corridor) continue;

            const group: number[] = [];
            const queue = [start];
            seen[start] = 1;
            while (queue.length) {
                const index = queue.pop() as number;
                group.push(index);
                const [i, j] = [index % planCells, Math.floor(index / planCells)];
                for (const [ni, nj] of [
                    [i + 1, j],
                    [i - 1, j],
                    [i, j + 1],
                    [i, j - 1],
                ]) {
                    const next = nj * planCells + ni;
                    if (this.at(ni, nj) !== spaces.corridor || seen[next]) continue;
                    seen[next] = 1;
                    queue.push(next);
                }
            }
            groups.push(group);
        }
        return groups.sort((a, b) => b.length - a.length);
    }
}
