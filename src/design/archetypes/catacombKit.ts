import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBoneHeap, addCandleLedge, addFallenSlab } from '../../construction/props/catacombProps';
import { expandRect } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { askew, fixtureState, footprintOf, turnsToward } from './recipes';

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
