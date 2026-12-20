import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { type FloorPlan, type PlanRoom, planWallHalf, spaces } from '../../construction/floorPlan';
import {
    addBoneHeap,
    addBoneStack,
    addCandleLedge,
    addFallenSlab,
    addSarcophagus,
    addSkullShelf,
    addSpilledNiche,
} from '../../construction/props/catacombProps';
import { expandRect } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { askew, claimAgainstRoomWall, fixtureState, footprintOf, turnsToward } from './recipes';

/** The most candles that give light in one chunk: the rest are stubs that have long since burned out. */
const litCandleBudget = 11;

const litSoFar = new WeakMap<ChunkContext, number>();

/**
 * Whether the candle at `at` is lit, as often as `odds` says and never past the chunk's budget of flames.
 * Where the wing's power is failing, which is to say its faith, fewer burn.
 */
export const candleBurns = (context: ChunkContext, at: Vec2, odds: number): boolean => {
    const used = litSoFar.get(context) ?? 0;
    if (used >= litCandleBudget) return false;

    const state = fixtureState(context.random, { flickering: 0, dead: 1 - odds }, context.blackoutAt(at));
    if (state === 'dead') return false;

    litSoFar.set(context, used + 1);
    return true;
};

/** A point on a wall and the turns that face a prop standing there into the room. */
export type WallPoint = { position: Vec2; turns: QuarterTurns };

/** The stretches of the edge wall at `side` clear of its opening by `margin`, and a metre in from its ends. */
const solidStretches = (context: ChunkContext, side: Side, margin: number): Vec2[] => {
    const span = openSpanOf(context.info.edges[side].shape);
    const size = context.size;
    if (!span) return [[1, size - 1]];

    return [
        [1, span[0] - margin],
        [span[1] + margin, size - 1],
    ].filter(([from, to]) => to - from > 0.6) as Vec2[];
};

/** Points about `spacing` apart along the edge walls that stand unbroken, as far from any opening as a stair needs. */
export const edgeWallPoints = (context: ChunkContext, spacing: number, margin = 1): WallPoint[] =>
    sides.flatMap((side) => {
        const [nx, , nz] = wallFaceNormal(side);
        return solidStretches(context, side, margin).flatMap(([from, to]) => {
            const count = Math.max(1, Math.floor((to - from) / spacing));
            return Array.from({ length: count }, (_, index): WallPoint => {
                const along = from + ((index + 0.5) * (to - from)) / count;
                const [x, , z] = wallFacePoint(side, along, 0, 0);
                return { position: [x, z], turns: turnsToward([nx, nz]) };
            });
        });
    });

/**
 * Points about `spacing` apart on the walls of a plan's corridors, each facing across the corridor: not where
 * another corridor or a doorway breaks the wall, nor within a metre of the end of a run.
 */
export const corridorWallPoints = (plan: FloorPlan, spacing: number): WallPoint[] => {
    const points: WallPoint[] = [];
    for (const { rect, axis } of plan.corridors) {
        const [a0, a1] = axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const [c0, c1] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
        const count = Math.floor((a1 - a0 - 2) / spacing);
        for (let index = 0; index < count; index++) {
            const along = a0 + 1 + ((index + 0.5) * (a1 - a0 - 2)) / count;
            for (const sign of [1, -1] as const) {
                const wall = sign === 1 ? c0 + planWallHalf : c1 - planWallHalf;
                const beyond = sign === 1 ? c0 - 0.3 : c1 + 0.3;
                const at = (across: number): Vec2 => (axis === 'x' ? [along, across] : [across, along]);
                const [mx, mz] = at(beyond);
                if (mx < 0.5 || mz < 0.5 || mx > 15.5 || mz > 15.5) continue;
                if (plan.grid.spaceAt([mx, mz]) === spaces.corridor) continue;

                const doorway = plan.doors.some(
                    (door) =>
                        door.axis === axis &&
                        Math.abs(door.at - (sign === 1 ? c0 : c1)) < 0.3 &&
                        along > door.span[0] - 0.8 &&
                        along < door.span[1] + 0.8,
                );
                if (doorway) continue;

                points.push({
                    position: at(wall),
                    turns: axis === 'x' ? (sign === 1 ? 0 : 2) : sign === 1 ? 3 : 1,
                });
            }
        }
    }
    return points;
};

/**
 * Sets a candle ledge at each of `points`, one in `every` of them, and lights the candle on a ledge as often
 * as `odds` says.
 */
export const hangLedges = (context: ChunkContext, points: readonly WallPoint[], every: number, odds: number): void => {
    const { random } = context;
    for (const { position, turns } of points) {
        if (!random.chance(1 / every)) continue;

        addCandleLedge(context, { position, turns }, candleBurns(context, position, odds), random.range(1.25, 1.65));
    }
};

/** A heap of bones or a fallen slab at the foot of the walls that `points` mark, here and there. */
export const strewRubble = (context: ChunkContext, points: readonly WallPoint[], odds: number): void => {
    const { random, placement } = context;
    for (const { position, turns } of points) {
        if (!random.chance(odds)) continue;

        const footprint = footprintOf({ position, turns }, [1, 0.6]);
        const out = expandRect(footprint, 0.2);
        if (!placement.claim(out, { borderMargin: 0.2 })) continue;

        const wall: QuarterTurns = turns;
        if (random.chance(0.5)) addFallenSlab(context, { position, turns: wall, pose: askew(random, 0.2) });
        else addBoneHeap(context, { position, turns: wall }, random.range(0.3, 0.55));
    }
};

/**
 * Furnishes a burial chamber off a gallery: a tomb or two in the middle, bones stacked along its walls, a
 * shelf of skulls, a niche pulled open, and a candle on a ledge that may still burn.
 */
export const furnishChamber = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    const [width, depth] = [interior.x1 - interior.x0, interior.z1 - interior.z0];
    const centre: Vec2 = [(interior.x0 + interior.x1) / 2, (interior.z0 + interior.z1) / 2];
    const lengthwise = width >= depth;
    const tomb = { position: centre, turns: (lengthwise ? 1 : 0) as QuarterTurns };
    const kind = random.weighted({ tomb: Math.min(width, depth) >= 2.1 ? 3 : 0, bones: 3, shrine: 1.4, niches: 1.4 });
    if (kind === 'tomb') {
        const footprint = footprintOf(tomb, [1.2, 2.7]);
        if (context.placement.claim(footprint, { borderMargin: 0.1 }))
            addSarcophagus(context, tomb, { effigy: random.chance(0.55), ajar: random.chance(0.35) });
    }
    const walls = random.shuffle([...sides]);
    let placed = 0;
    for (const side of walls) {
        if (placed >= 2) break;

        const wideEnough = side === 'n' || side === 's' ? width : depth;
        const length = Math.min(wideEnough - 0.5, random.range(1.4, 2.6));
        if (length < 0.8) continue;

        if (kind === 'bones' || kind === 'tomb') {
            const placement = claimAgainstRoomWall(context, room.rect, side, [length, 0.5], 0);
            if (!placement) continue;

            addBoneStack(context, placement, length, random.range(0.9, 1.5), 0.5);
            placed++;
        } else if (kind === 'shrine') {
            const placement = claimAgainstRoomWall(context, room.rect, side, [length, 0.3], 0);
            if (!placement) continue;

            addSkullShelf(context, placement, length, random.range(1, 1.3));
            placed++;
        } else {
            const placement = claimAgainstRoomWall(context, room.rect, side, [1.2, 1], 0);
            if (!placement) continue;

            addSpilledNiche(context, placement);
            placed++;
        }
    }
    const back = random.pick(sides);
    const ledge = claimAgainstRoomWall(context, room.rect, back, [0.4, 0.05], 0, random.range(-0.5, 0.5));
    if (ledge) addCandleLedge(context, ledge, candleBurns(context, ledge.position, 0.55), random.range(1.3, 1.6));
};
