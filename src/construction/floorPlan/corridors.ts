import { clamp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { Axis, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeAxis, otherAxis } from '../edgeFrame';
import { type CellRect, cellSize, type PlanGrid, planCell, planCells, spaces } from './grid';

/**
 * Corridor networks on the plan grid. Every network is one connected piece, and reaches every opening of
 * the chunk through a vestibule just inside it, so a corridor seems to carry on from the chunk next door.
 */

/** A straight piece of corridor and the way it runs. */
export type CorridorPiece = { cells: CellRect; axis: Axis };

/** How a plan comes in from a side of the chunk: across `mouth` cells, through a vestibule `depth` deep. */
export type PlanEntrance = { side: Side; mouth: Vec2; depth: number };

/** What a layout fills the middle of a ring with. */
export type CoreKind = 'rooms' | 'sealed' | 'lightwell';

/** `hall` carves no corridors of its own: the plan's halls and the ways in to them are all its circulation. */
export type PlanLayout = 'spine' | 'ring' | 'warren' | 'hall';

export type Carver = { grid: PlanGrid; pieces: CorridorPiece[]; width: number; random: SeededRandom };

const middle = ([a, b]: Vec2) => (a + b) / 2;

/** `length` cells starting near `start`, kept inside the chunk. */
const spanFrom = (start: number, length: number): Vec2 => {
    const from = clamp(Math.round(start), 0, planCells - length);
    return [from, from + length];
};

/** Fills a corridor `width` cells wide along `axis`, between `along` (cell coordinates) and centred on `across`. */
export const carveStraight = (carver: Carver, axis: Axis, along: Vec2, across: number, width = carver.width) => {
    const low = Math.max(0, Math.floor(Math.min(...along) - width / 2));
    const high = Math.min(planCells, Math.ceil(Math.max(...along) + width / 2));
    const [c0, c1] = spanFrom(across - width / 2, width);
    const cells = axis === 'x' ? { i0: low, i1: high, j0: c0, j1: c1 } : { i0: c0, i1: c1, j0: low, j1: high };
    carver.grid.fill(cells, spaces.corridor);
    carver.pieces.push({ cells, axis });
};

/** A corridor from `from` to `to` (cell coordinates as `[i, j]`), along `first` and then round one corner. */
export const carveElbow = (carver: Carver, from: Vec2, to: Vec2, first: Axis): void => {
    const corner: Vec2 = first === 'x' ? [to[0], from[1]] : [from[0], to[1]];
    const index = (axis: Axis) => (axis === 'x' ? 0 : 1);
    const [a, b] = [index(first), index(otherAxis(first))];
    if (Math.abs(corner[a] - from[a]) > 0.01) carveStraight(carver, first, [from[a], corner[a]], from[b]);
    if (Math.abs(to[b] - corner[b]) > 0.01) carveStraight(carver, otherAxis(first), [corner[b], to[b]], corner[a]);
};

/** Whether the elbow from `from` to `to`, along `first` and then round its corner, runs into a stair. */
const elbowMeetsStair = (grid: PlanGrid, from: Vec2, to: Vec2, first: Axis): boolean => {
    const corner: Vec2 = first === 'x' ? [to[0], from[1]] : [from[0], to[1]];
    return [
        [from, corner],
        [corner, to],
    ].some(([a, b]) => {
        const steps = Math.ceil(Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])) * 2;
        return Array.from({ length: steps + 1 }, (_, step) => step / Math.max(1, steps)).some(
            (t) => grid.at(Math.floor(a[0] + (b[0] - a[0]) * t), Math.floor(a[1] + (b[1] - a[1]) * t)) === spaces.stair,
        );
    });
};

/** The axis an elbow from `from` to `to` sets out along: either, at random, but one that goes round the stairs. */
const elbowAxis = (carver: Carver, from: Vec2, to: Vec2): Axis => {
    const first: Axis = carver.random.chance(0.5) ? 'x' : 'z';
    const other = otherAxis(first);
    return elbowMeetsStair(carver.grid, from, to, first) && !elbowMeetsStair(carver.grid, from, to, other)
        ? other
        : first;
};

/** The centre of the corridor cell nearest `point`, or nothing while there is no corridor. */
const nearestCorridor = (grid: PlanGrid, [u, v]: Vec2): Vec2 | undefined => {
    let best: { point: Vec2; distance: number } | undefined;
    for (let j = 0; j < planCells; j++) {
        for (let i = 0; i < planCells; i++) {
            if (grid.at(i, j) !== spaces.corridor) continue;

            const distance = Math.abs(i + 0.5 - u) + Math.abs(j + 0.5 - v);
            if (!best || distance < best.distance) best = { point: [i + 0.5, j + 0.5], distance };
        }
    }
    return best?.point;
};

/** Every opening of the chunk as a way into the plan. Open sides get a mouth of their own; the rest is walled. */
export const entrancesOf = (context: ChunkContext, random: SeededRandom, width: number): PlanEntrance[] =>
    sides.flatMap((side): PlanEntrance[] => {
        const { shape } = context.info.edges[side];
        if (shape.kind === 'wall') return [];
        if (shape.kind === 'open') {
            const length = width + random.integer(1, 4);
            const mouth = spanFrom(random.range(3, planCells - 3 - length), length);
            return [{ side, mouth, depth: 2 }];
        }
        const low = Math.floor((shape.start - 0.3) / planCell);
        const high = Math.ceil((shape.end + 0.3) / planCell);
        const length = Math.max(width, high - low);
        const mouth = spanFrom((low + high) / 2 - length / 2, length);
        return [{ side, mouth, depth: 2 }];
    });

/** The vestibule inside an entrance, and the middle of its inner end, where the corridor leaves it. */
const vestibuleOf = ({ side, mouth, depth }: PlanEntrance): { cells: CellRect; inner: Vec2 } => {
    const [a0, a1] = mouth;
    const centre = middle(mouth);
    switch (side) {
        case 'n':
            return { cells: { i0: a0, i1: a1, j0: 0, j1: depth }, inner: [centre, depth] };
        case 's':
            return {
                cells: { i0: a0, i1: a1, j0: planCells - depth, j1: planCells },
                inner: [centre, planCells - depth],
            };
        case 'w':
            return { cells: { i0: 0, i1: depth, j0: a0, j1: a1 }, inner: [depth, centre] };
        case 'e':
            return {
                cells: { i0: planCells - depth, i1: planCells, j0: a0, j1: a1 },
                inner: [planCells - depth, centre],
            };
    }
};

/** Opens the vestibule and runs a corridor from it to the nearest corridor already there. */
export const connectEntrance = (carver: Carver, entrance: PlanEntrance): void => {
    const { cells, inner } = vestibuleOf(entrance);
    const target = nearestCorridor(carver.grid, inner);
    const inward = otherAxis(edgeAxis(entrance.side));
    carver.grid.fill(cells, spaces.corridor);
    carver.pieces.push({ cells, axis: inward });
    if (target) carveElbow(carver, inner, target, inward);
};

/** Makes `cells` corridor and joins them to the nearest corridor, as at the foot of a stair. */
export const connectArea = (carver: Carver, cells: CellRect): void => {
    const centre: Vec2 = [(cells.i0 + cells.i1) / 2, (cells.j0 + cells.j1) / 2];
    const target = nearestCorridor(carver.grid, centre);
    carver.grid.fill(cells, spaces.corridor);
    if (target) carveElbow(carver, centre, target, elbowAxis(carver, centre, target));
};

/** Joins any corridor cut off from the largest piece to it, the shortest way. */
export const joinCorridors = (carver: Carver): void => {
    for (let round = 0; round < 8; round++) {
        const [main, ...rest] = carver.grid.corridorComponents();
        if (!rest.length) return;

        const point = (index: number): Vec2 => [(index % planCells) + 0.5, Math.floor(index / planCells) + 0.5];
        let best: { from: Vec2; to: Vec2; distance: number } | undefined;
        for (const a of rest[0]) {
            for (const b of main) {
                const [from, to] = [point(a), point(b)];
                const distance = Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]);
                if (!best || distance < best.distance) best = { from, to, distance };
            }
        }
        if (best) carveElbow(carver, best.from, best.to, elbowAxis(carver, best.from, best.to));
    }
};

/**
 * A spine down the chunk, lined up with an opening at one end where there is one, stopping short of the
 * far wall as often as not; sometimes a cross corridor makes a T or a crossing of it.
 */
export const carveSpine = (carver: Carver, entrances: readonly PlanEntrance[]): void => {
    const { random, width } = carver;
    const endsOf = (axis: Axis) => entrances.filter((entrance) => edgeAxis(entrance.side) !== axis);
    const [alongX, alongZ] = [endsOf('x').length, endsOf('z').length];
    const axis: Axis = alongX === alongZ ? random.pick(['x', 'z'] as const) : alongX > alongZ ? 'x' : 'z';
    const ends = endsOf(axis);
    const lowest = width / 2 + 1;
    const across = ends.length
        ? clamp(middle(random.pick(ends).mouth), lowest, planCells - lowest)
        : planCells / 2 + random.range(-4, 4);
    const reaches = (end: Side) =>
        ends.some((entrance) => entrance.side === end && Math.abs(middle(entrance.mouth) - across) < width / 2);
    const [startSide, endSide]: Side[] = axis === 'x' ? ['w', 'e'] : ['n', 's'];
    const from = reaches(startSide) ? 0 : random.integer(1, 6);
    const to = reaches(endSide) ? planCells : planCells - random.integer(1, 6);
    carveStraight(carver, axis, [from + width / 2, to - width / 2], across);
    if (!random.chance(0.45)) return;

    const at = random.range(planCells * 0.3, planCells * 0.7);
    const reach: Vec2 = random.chance(0.5) ? [0, planCells] : random.pick([[0, across] as Vec2, [across, planCells]]);
    carveStraight(carver, otherAxis(axis), reach, at, Math.max(3, width - random.integer(0, 1)));
};

/** A corridor round a core, the core a block of rooms, a sealed shaft or a court of light. Returns the core. */
export const carveRing = (carver: Carver): CellRect => {
    const { random, width } = carver;
    const span = (): Vec2 => {
        const outer = random.integer(8, 13) + width * 2;
        const start = clamp(Math.round((planCells - outer) / 2 + random.range(-3, 3)), 3, planCells - outer - 3);
        return [start, start + outer];
    };
    const [[i0, i1], [j0, j1]] = [span(), span()];
    const bands: CorridorPiece[] = [
        { cells: { i0, i1, j0, j1: j0 + width }, axis: 'x' },
        { cells: { i0, i1, j0: j1 - width, j1 }, axis: 'x' },
        { cells: { i0, i1: i0 + width, j0, j1 }, axis: 'z' },
        { cells: { i0: i1 - width, i1, j0, j1 }, axis: 'z' },
    ];
    for (const band of bands) {
        carver.grid.fill(band.cells, spaces.corridor);
        carver.pieces.push(band);
    }
    return { i0: i0 + width, i1: i1 - width, j0: j0 + width, j1: j1 - width };
};

/** Narrow passages splitting the chunk again and again, each running the length of the block it splits. */
export const carveWarren = (carver: Carver): void => {
    const { random, width } = carver;
    const smallest = 5;
    const split = (block: CellRect, depth: number): void => {
        const [wide, deep] = cellSize(block);
        const long = Math.max(wide, deep);
        if (long < smallest * 2 + width || depth > 3 || (depth > 1 && !random.chance(0.7))) return;

        const acrossX = wide >= deep;
        const [low, high] = acrossX ? [block.i0, block.i1] : [block.j0, block.j1];
        const cut = random.integer(low + smallest, high - smallest - width);
        const cells = acrossX ? { ...block, i0: cut, i1: cut + width } : { ...block, j0: cut, j1: cut + width };
        carver.grid.fill(cells, spaces.corridor);
        carver.pieces.push({ cells, axis: acrossX ? 'z' : 'x' });
        const before = acrossX ? { ...block, i1: cut } : { ...block, j1: cut };
        const after = acrossX ? { ...block, i0: cut + width } : { ...block, j0: cut + width };
        split(before, depth + 1);
        split(after, depth + 1);
    };
    split({ i0: 0, j0: 0, i1: planCells, j1: planCells }, 0);
};
