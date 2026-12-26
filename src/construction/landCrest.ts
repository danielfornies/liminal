import { finishedZone } from '../design/finishes';
import { frontOn } from '../design/fronts';
import { worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ChunkRecord, Side } from '../types/world';
import type { LandBorder } from '../types/zones';
import { wallFacePoint } from './edgeFrame';
import type { EdgeOwner } from './walls';

/**
 * The top of a wall that is the land itself, as the rock along a shore or the bank of a swamp is: never a straight line,
 * and nowhere the same. The chunk that is built and the stand-in for it far off have the one crest, so that a place keeps
 * its outline as it comes nearer.
 */

/** What such a wall is of. */
export type LandWall = 'rock' | 'earth' | 'hedge';

/**
 * How the crest of each runs, in metres:
 *
 * - It `rises` up to that share of the wall's height over it, and no more than `most`.
 * - Its swells are `long`, and the breaks in them `short`, which make up `broken` of it. The swells come to an edge
 *   as far as it is `sharp`, from 0 to 1.
 * - Its face hangs out up to `bulges` over a passer-by's head.
 */
export const landWallConfig = {
    rock: { rises: 0.55, most: 5, long: 6.5, short: 1.9, broken: 0.42, sharp: 0.8, bulges: 0.9 },
    earth: { rises: 0.45, most: 3, long: 5, short: 1.5, broken: 0.3, sharp: 0.25, bulges: 0.6 },
    hedge: { rises: 0.22, most: 1.6, long: 3.6, short: 1.1, broken: 0.5, sharp: 0, bulges: 0.4 },
} as const satisfies Record<LandWall, Record<string, number>>;

/** The land a zone's `border` toward its like is of, wherever a wall stands in place of it. */
const landOfBorder: Partial<Record<LandBorder, LandWall>> = { cliff: 'rock', mire: 'earth', railings: 'hedge' };

const landOf = ({ zone, finish }: ChunkRecord): LandWall | undefined => {
    const { crags, border } = finishedZone(zones[zone], finish).form ?? {};
    return crags ? 'rock' : border && landOfBorder[border];
};

/** What the wall on `side` is of, where it is the land's own and no building shows a front there. */
export const landWallOn = ({ info, isOutdoor }: EdgeOwner, side: Side): LandWall | undefined => {
    const { shape, neighbor } = info.edges[side];
    if (!isOutdoor || shape.kind === 'open' || frontOn(info.record.zone, neighbor.zone)) return undefined;

    return landOf(info.record);
};

/** Over how many metres a crest runs down to the end of its wall, and how low it lies there between two stretches of land. */
const ending = { over: 6, low: 1.7 } as const;

const alongSides: Record<Side, readonly [Side, Side]> = { n: ['w', 'e'], s: ['w', 'e'], w: ['n', 's'], e: ['n', 's'] };

/** From 0 at an end of the wall that stands free, no wall of the chunk's own meeting it there, to 1 well along it. */
export const awayFromEnds = ({ info, size }: EdgeOwner, side: Side, along: number): number => {
    const isFree = (beside: Side) => info.edges[beside].shape.kind === 'open';
    const [before, after] = alongSides[side];
    return (
        (isFree(before) ? smoothstep(0, ending.over, along) : 1) *
        (isFree(after) ? smoothstep(0, ending.over, size - along) : 1)
    );
};

/** The world's own point `along` the wall on `side`. */
export const worldAlong = ({ info, size }: EdgeOwner, side: Side, along: number): Vec2 => {
    const [x, , z] = wallFacePoint(side, along, 0, -worldConfig.wallHalfThickness);
    return [info.coordinates.x * size + x, info.coordinates.z * size + z];
};

/**
 * How high the wall of `land` on `side` stands `along` it. It hides whatever is behind it up to `height`, so it only rises
 * from there. Where the land goes on behind it there is nothing to hide, and it sinks too, though never under `least`.
 */
export const landCrest = (
    owner: EdgeOwner,
    side: Side,
    land: LandWall,
    [least, height]: Vec2,
): ((along: number) => number) => {
    const { rises, most, long, short, broken, sharp } = landWallConfig[land];
    const seed = hash(owner.info.worldSeed, 'land crest');
    const { neighbor, shape } = owner.info.edges[side];
    const goesOn = land !== 'hedge' && shape.kind === 'wall' && landOf(neighbor) !== undefined;
    const swell = Math.min(most, height * rises);
    return (along) => {
        const [x, z] = worldAlong(owner, side, along);
        const round = valueNoise(x / long, z / long, seed);
        const edged = 1 - 3 * Math.abs(valueNoise(x / long, z / long, seed + 2));
        const noise = lerp(round, edged, sharp) * (1 - broken) + valueNoise(x / short, z / short, seed + 1) * broken;
        const share = clamp(0.5 + noise * 0.8, 0, 1);
        const away = awayFromEnds(owner, side, along);
        if (!goesOn) return height + swell * share * away;

        const lowest = Math.min(height, Math.max(least, ending.low));
        return Math.max(lowest, lerp(lowest, height * 0.6 + swell * 1.6 * share, away));
    };
};
