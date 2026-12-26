import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeAxis } from '../../construction/edgeFrame';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addPathGuard, type GuardOptions } from '../../construction/elements/organic';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import {
    buildFloorPlan,
    corridorLightPoints,
    type FloorPlan,
    layFloorPlan,
    type PlanStyle,
    planCell,
    planWallHalf,
    spaces,
} from '../../construction/floorPlan';
import type { CellRect } from '../../construction/floorPlan/grid';
import { contactRuns } from '../../construction/floorPlan/rooms';
import { addFlushLight } from '../../construction/props/grandProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectCorners } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { stairLookFor, stairOf } from '../stairLooks';
import { facingInto } from './cityRecipes';
import { corridorSoffit, lowerCeilingOver } from './planRecipes';

/** The paints a tenement's front doors and letter boxes come in, one to a wing. */
export const housePaints = ['enamelGreen', 'paintRed', 'paintBlue', 'paintCream'] as const;

/** A passage of the house is narrow, and lit no more than it takes to find a keyhole. */
export const passageCandela = 2.6;

/** The house as one mass: passages in from every way in, and nothing else but what a room hollows out of it. */
export const housePlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.5, 1.5],
    roomWidth: [3, 5],
    roomDepth: 16,
    hall: 0,
    door: { width: 0.95, height: 2.15 },
    locked: 1,
    solid: 1,
    connecting: 0,
};

/** Whether a space of the plan is floor to walk on. */
export const isWalked = (space: number): boolean => space === spaces.corridor;

/** The rooms `halls` hollowed out of the house, with its passages in to them, all under one low ceiling. */
export const hollowHouse = (context: ChunkContext, halls: Rect[], style: PlanStyle = housePlan): FloorPlan => {
    const plan = layFloorPlan(context, style, { halls });
    buildFloorPlan(context, plan, { leaf: 'panel', casing: 'doorFrame', leafOpen: 0 });
    lowerCeilingOver(context, plan, isWalked, corridorSoffit);
    return plan;
};

/** The way down under a house: half its well, the width of its stair, the floor left round it, and what it is built of. */
type HouseWell = {
    half: number;
    stair: number;
    walk: number;
    style: PlanStyle;
    guard: Pick<GuardOptions, 'style' | 'material'>;
    wall: MaterialKey;
    floor: MaterialKey;
};

/** A stair down the walls of a well, in a hall of the house hardly wider than it, as far as the layout has it go. */
export const sinkHouseStair = (
    context: ChunkContext,
    { half, stair: width, walk, style, guard, wall, floor }: HouseWell,
): { plan: FloorPlan; hole: Rect; middle: Vec2; depth: number } => {
    const middle: Vec2 = [context.size / 2, context.size / 2];
    const hole = rectAround(middle, half);
    const stair = { width, ...stairOf(stairLookFor(context)) };
    const plan = context.overWayBelow(() => hollowHouse(context, [expandRect(hole, walk)], style));
    const { depth, firstWall } = addDescendingShaft(context, hole, {
        fallback: context.random.pick([6, 9]),
        wall,
        floor,
        stair,
    });
    addWellStair(context, hole, { ...stair, guard, from: 0, to: -depth, firstWall });
    addPathGuard(context, rectCorners(hole), 0, {
        ...guard,
        closed: true,
        gaps: [wellStairEntry(hole, firstWall, width)],
    });
    return { plan, hole, middle, depth };
};

/** A lamp now and then along the passages of `plan`. */
export const lightPassages = (context: ChunkContext, plan: FloorPlan): void =>
    context.underSoffit(corridorSoffit, () => {
        for (const { point } of corridorLightPoints(plan, 5))
            if (context.blackoutAt(point) < 0.5 && context.random.chance(0.75))
                addFlushLight(context, point, passageCandela);
    });

const cellsOf = ({ x0, z0, x1, z1 }: Rect): CellRect => ({
    i0: Math.round(x0 / planCell),
    j0: Math.round(z0 / planCell),
    i1: Math.round(x1 / planCell),
    j1: Math.round(z1 / planCell),
});

/** The sides that meet the wall at each side, the one at its lower end first. */
const endSides = { n: ['w', 'e'], s: ['w', 'e'], w: ['n', 's'], e: ['n', 's'] } as const satisfies Record<
    Side,
    readonly [Side, Side]
>;

/** What a room lines its walls with: how `depth` deep it is, and the ends of the room it has `walled` itself, where the plan has none. */
type Lining = { depth: number; walled?: readonly Side[] };

/** Floor left beside a way in at a corner, in metres. */
const besideWay = 1.5;

/**
 * The stretches of `hall`'s wall at `side` that nothing opens through, in metres along it, the longest first. Each stops
 * short of a way in round the corner that something `depth` deep against the wall would stand across.
 */
const solidStretches = (plan: FloorPlan, hall: Rect, side: Side, { depth, walled = [] }: Lining): Vec2[] => {
    const cells = cellsOf(hall);
    const isAcross = edgeAxis(side) === 'x';
    const [low, high] = (isAcross ? [hall.x0, hall.x1] : [hall.z0, hall.z1]) as Vec2;
    const wall = { n: hall.z0, s: hall.z1, w: hall.x0, e: hall.x1 }[side];
    const isOpenBeside = (end: Side) =>
        !walled.includes(end) &&
        contactRuns(plan.grid, cells, end, isWalked).some(([from, to]) =>
            side === 'n' || side === 'w' ? from * planCell < wall + depth : to * planCell > wall - depth,
        );
    const [atLow, atHigh] = endSides[side].map(isOpenBeside);
    return contactRuns(plan.grid, cells, side, (space) => space === spaces.sealed)
        .map(
            ([from, to]): Vec2 => [
                Math.max(from * planCell, low + (atLow ? besideWay : planWallHalf)),
                Math.min(to * planCell, high - (atHigh ? besideWay : planWallHalf)),
            ],
        )
        .filter(([from, to]) => to > from)
        .sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
};

/** The middle of the stretch `[from, to]` of `hall`'s wall at `side`, `off` metres out from its face, facing the hall. */
const onHallWall = (hall: Rect, side: Side, [from, to]: Vec2, off: number): PropPlacement => {
    const along = (from + to) / 2;
    const out = planWallHalf + off;
    const position: Vec2 = (
        {
            n: [along, hall.z0 + out],
            s: [along, hall.z1 - out],
            w: [hall.x0 + out, along],
            e: [hall.x1 - out, along],
        } as const satisfies Record<Side, Vec2>
    )[side];
    return { position, turns: facingInto(side) };
};

/** The floor along the stretch `[from, to]` of `hall`'s wall at `side`, `depth` deep. */
const stripOf = (hall: Rect, side: Side, [from, to]: Vec2, depth: number): Rect =>
    ({
        n: { x0: from, x1: to, z0: hall.z0, z1: hall.z0 + depth },
        s: { x0: from, x1: to, z0: hall.z1 - depth, z1: hall.z1 },
        w: { x0: hall.x0, x1: hall.x0 + depth, z0: from, z1: to },
        e: { x0: hall.x1 - depth, x1: hall.x1, z0: from, z1: to },
    })[side];

/**
 * Something built in along the whole of `hall`'s wall at `side`, wherever nothing opens through it for `least` metres:
 * `draw` is given the middle of each stretch, the longest first, with its origin `off` metres from the wall. Returns how
 * many stretches it filled.
 */
export const buildAlong = (
    context: ChunkContext,
    { plan, hall }: { plan: FloorPlan; hall: Rect },
    side: Side,
    { off = 0, least = 1, inset = 0, ...lining }: Lining & { off?: number; least?: number; inset?: number },
    draw: (placement: PropPlacement, length: number, isLongest: boolean) => void,
): number => {
    let filled = 0;
    for (const [start, end] of solidStretches(plan, hall, side, lining)) {
        const stretch: Vec2 = [start + inset, end - inset];
        const length = stretch[1] - stretch[0];
        if (length < least) continue;

        context.placement.reserve(stripOf(hall, side, stretch, lining.depth + planWallHalf));
        draw(onHallWall(hall, side, stretch, off), length, filled === 0);
        filled++;
    }
    return filled;
};
