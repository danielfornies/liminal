import type { SeededRandom } from '../../shared/random';
import type { Axis, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { edgeAxis } from '../edgeFrame';
import { type CellRect, cellBeyond, cellSize, type PlanGrid, planCell, sideSpan, spaces } from './grid';

/** How a room is cut out of what the corridors leave, and how it is entered. */
export type RoomRules = {
    /** Room frontage along the corridor, in metres. */
    roomWidth: Vec2;
    /** Rooms deeper than this, in metres, split into a front room and one reached through it. */
    roomDepth: number;
    /** Odds that a large block stays one hall. */
    hall: number;
    door: { width: number; height: number };
    /** Odds that a room nobody passes through keeps its door shut. Shut rooms are never furnished or lit. */
    locked: number;
    /** Odds that a room nobody passes through is solid instead: no door to it, only wall. None unless given. */
    solid?: number;
    /** Odds of a door between two neighbouring rooms, beyond those needed to reach rooms behind rooms. */
    connecting: number;
    /** Puts connecting doors in the middle of their walls, so they line up from room to room: an enfilade. */
    alignConnecting?: boolean;
};

/**
 * A door on the line between two spaces: a wall along `axis` standing at `at` metres across it, the door
 * filling `span` metres along it. `spaces` are the spaces on the lower and higher side of the line; the
 * leaf swings towards `into` (+1 the higher side). `leaf` is filled in when the plan is built.
 */
export type PlanDoor = {
    axis: Axis;
    at: number;
    span: Vec2;
    height: number;
    spaces: [number, number];
    into: 1 | -1;
};

export type DraftRoom = {
    id: number;
    cells: CellRect;
    /** The side it was laid out to face a corridor from, if any. */
    front?: Side;
    /** Reached through another room rather than from a corridor. */
    inner: boolean;
    locked: boolean;
    doors: PlanDoor[];
    /** The room its way in passes through, for rooms behind rooms. */
    via?: number;
};

/** Splits `length` cells into pieces between `minimum` and `maximum` long, as far as it goes. */
const partitionCells = (random: SeededRandom, length: number, minimum: number, maximum: number): number[] => {
    const pieces: number[] = [];
    let left = length;
    while (left > maximum) {
        const piece = random.integer(minimum, Math.min(maximum, left - minimum));
        pieces.push(piece);
        left -= piece;
    }
    pieces.push(left);
    return pieces;
};

/** Runs of cells along `side` of `rect` whose neighbour across it passes `test`, as `[from, to)` along it. */
export const contactRuns = (grid: PlanGrid, rect: CellRect, side: Side, test: (space: number) => boolean): Vec2[] => {
    const runs: Vec2[] = [];
    const [a0, a1] = sideSpan(rect, side);
    let start = -1;
    for (let along = a0; along <= a1; along++) {
        const hit = along < a1 && test(cellBeyond(grid, rect, side, along));
        if (hit && start < 0) start = along;
        if (!hit && start >= 0) {
            runs.push([start, along]);
            start = -1;
        }
    }
    return runs;
};

const isCorridor = (space: number) => space === spaces.corridor;

export const contactLength = (grid: PlanGrid, rect: CellRect, side: Side) =>
    contactRuns(grid, rect, side, isCorridor).reduce((sum, [a, b]) => sum + b - a, 0);

/** The cells `depth` (a range of cells from the front wall) by `along` of a block that faces `front`. */
const bandCells = (block: CellRect, front: Side, [d0, d1]: Vec2, [a0, a1]: Vec2): CellRect => {
    switch (front) {
        case 'n':
            return { i0: a0, i1: a1, j0: block.j0 + d0, j1: block.j0 + d1 };
        case 's':
            return { i0: a0, i1: a1, j0: block.j1 - d1, j1: block.j1 - d0 };
        case 'w':
            return { i0: block.i0 + d0, i1: block.i0 + d1, j0: a0, j1: a1 };
        case 'e':
            return { i0: block.i1 - d1, i1: block.i1 - d0, j0: a0, j1: a1 };
    }
};

/**
 * Cuts a block into rooms in rows along its corridor side. A block too deep for one row gets a second,
 * facing a corridor behind it if there is one and otherwise reached through the first.
 */
export const subdivideBlock = (
    grid: PlanGrid,
    block: CellRect,
    random: SeededRandom,
    rules: RoomRules,
): Omit<DraftRoom, 'id' | 'doors' | 'locked'>[] => {
    const contact = Object.fromEntries(sides.map((side) => [side, contactLength(grid, block, side)])) as Record<
        Side,
        number
    >;
    const [wide, deep] = cellSize(block);
    const ranked = random.shuffle([...sides]).sort((a, b) => contact[b] - contact[a]);
    const front = contact[ranked[0]] >= 3 ? ranked[0] : wide >= deep ? 'n' : 'w';
    const depth = edgeAxis(front) === 'x' ? deep : wide;
    const span = sideSpan(block, front);
    const maximumDepth = Math.max(3, Math.round(rules.roomDepth / planCell));
    if (contact[front] >= 3 && wide * deep >= 60 && depth <= maximumDepth * 2 && random.chance(rules.hall))
        return [{ cells: block, front, inner: false }];

    const back = oppositeSide[front];
    const facesBack = contact[back] >= 3;
    const split =
        depth <= maximumDepth + 2
            ? depth
            : facesBack
              ? Math.round(depth / 2)
              : Math.max(3, Math.min(depth - 3, random.integer(Math.round(maximumDepth * 0.6), maximumDepth)));
    const [minimum, maximum] = rules.roomWidth.map((metres) => Math.max(3, Math.round(metres / planCell)));
    const rows: { depth: Vec2; front?: Side; inner: boolean }[] = [
        { depth: [0, split], front, inner: contact[front] < 3 },
    ];
    if (split < depth) rows.push({ depth: [split, depth], front: facesBack ? back : undefined, inner: !facesBack });
    return rows.flatMap((row) => {
        let along = span[0];
        return partitionCells(random, span[1] - span[0], minimum, maximum).map((length) => {
            const cells = bandCells(block, front, row.depth, [along, along + length]);
            along += length;
            return { cells, front: row.front, inner: row.inner };
        });
    });
};

/** The line between `room` and what lies across its `side`: the axis it runs along and where it stands. */
const lineOf = (cells: CellRect, side: Side): { axis: Axis; at: number; into: 1 | -1 } => {
    switch (side) {
        case 'n':
            return { axis: 'x', at: cells.j0 * planCell, into: 1 };
        case 's':
            return { axis: 'x', at: cells.j1 * planCell, into: -1 };
        case 'w':
            return { axis: 'z', at: cells.i0 * planCell, into: 1 };
        case 'e':
            return { axis: 'z', at: cells.i1 * planCell, into: -1 };
    }
};

/**
 * A door in `room`'s wall on `side`, somewhere on the run of cells `run` shared with `other`, swinging
 * into the room. Doors sit near a corner as often as in the middle, unless `centred`.
 */
export const doorOnRun = (
    random: SeededRandom,
    rules: RoomRules,
    room: DraftRoom,
    side: Side,
    run: Vec2,
    other: number,
    centred = false,
): PlanDoor | undefined => {
    const low = run[0] * planCell + 0.25;
    const high = run[1] * planCell - 0.25;
    const width = Math.min(rules.door.width, high - low);
    if (width < 0.85) return undefined;

    const slack = high - low - width;
    const start = low + slack * (centred ? 0.5 : random.pick([0, 0, 0.5, 1, 0.15]));
    const { axis, at, into } = lineOf(room.cells, side);
    const facesLower = into === 1;
    return {
        axis,
        at,
        span: [start, start + width],
        height: rules.door.height,
        spaces: facesLower ? [other, room.id] : [room.id, other],
        into,
    };
};

/** The longest run of `room`'s cells along any side that borders a space passing `test`. */
export const longestContact = (
    grid: PlanGrid,
    room: DraftRoom,
    test: (space: number) => boolean,
    preferred?: Side,
): { side: Side; run: Vec2 } | undefined => {
    const longestOn = (candidates: readonly Side[]) => {
        let best: { side: Side; run: Vec2 } | undefined;
        for (const side of candidates) {
            for (const run of contactRuns(grid, room.cells, side, test)) {
                if (run[1] - run[0] >= 3 && (!best || run[1] - run[0] > best.run[1] - best.run[0]))
                    best = { side, run };
            }
        }
        return best;
    };
    return (preferred && longestOn([preferred])) || longestOn(sides);
};
